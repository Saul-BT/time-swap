import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DAY_MS } from '../common/config/domain-config';
import { calendarDayOf, slotOf } from '../common/time/member-calendar';
import type { Appointment, PendingItem, ProposalChange, WaitingItem } from '../home/member-home.types';
import { minutesToHours } from '../ledger/ledger.constants';
import { displayName } from '../user/member-identity';
import { AgreementAcceptance } from './entities/agreement-acceptance.entity';
import { AgreementVersion, ServiceItem } from './entities/agreement-version.entity';
import { Agreement } from './entities/agreement.entity';
import { Obligation } from './entities/obligation.entity';
import { AgreementStatus } from './enums/agreement-status.enum';
import { ExchangeStatus } from './enums/exchange-status.enum';
import { ObligationStatus } from './enums/obligation-status.enum';

/** How far ahead the home lists appointments. */
export const APPOINTMENT_WINDOW_MS = 30 * DAY_MS;

export type AgreementHome = {
    pending: PendingItem[];
    waiting: WaitingItem[];
    appointments: Appointment[];
};

/** The service of a version that concerns the member: the one they receive, else the first. */
function serviceFor(version: AgreementVersion, memberId: number): ServiceItem {
    return version.services.find((s) => s.recipientId === memberId) ?? version.services[0];
}

/**
 * @example shortTitleOf('Clases de guitarra eléctrica') // 'Clases de'
 */
export function shortTitleOf(title: string): string {
    return title.split(/\s+/).slice(0, 2).join(' ');
}

/** What moved from the previous version, most visible first. */
export function changeBetween(
    previous: AgreementVersion | undefined,
    current: AgreementVersion,
    memberId: number,
): ProposalChange | undefined {
    if (!previous) return undefined;
    const before = previous.startDateTime ? slotOf(previous.startDateTime) : undefined;
    const after = current.startDateTime ? slotOf(current.startDateTime) : undefined;
    if (before?.day !== after?.day) return 'day';
    if (before?.time !== after?.time) return 'time';
    if (serviceFor(previous, memberId).expectedMinutes !== serviceFor(current, memberId).expectedMinutes) return 'hours';
    return undefined;
}

@Injectable()
export class AgreementHomeService {
    constructor(private readonly dataSource: DataSource) {}

    async forMember(memberId: number, now = new Date()): Promise<AgreementHome> {
        const em = this.dataSource.manager;
        const agreements = await em.find(Agreement, {
            where: [
                { provider: { id: memberId }, status: In([AgreementStatus.PROPOSED, AgreementStatus.ACTIVE]) },
                { receiver: { id: memberId }, status: In([AgreementStatus.PROPOSED, AgreementStatus.ACTIVE]) },
            ],
            relations: { provider: true, receiver: true, listing: true },
        });
        if (agreements.length === 0) return { pending: [], waiting: [], appointments: [] };

        const ids = agreements.map((a) => a.id);
        const versions = await em.find(AgreementVersion, { where: { agreement: { id: In(ids) } }, relations: { agreement: true } });
        const acceptances = await em.find(AgreementAcceptance, {
            where: { agreement: { id: In(ids) }, user: { id: memberId } },
            relations: { agreement: true },
        });
        const obligations = await em.find(Obligation, {
            where: { exchange: { agreement: { id: In(ids) }, status: ExchangeStatus.ACTIVE } },
            relations: { performer: true, recipient: true, exchange: { agreement: true } },
        });

        const versionOf = (agreementId: number, version: number) =>
            versions.find((v) => v.agreement.id === agreementId && v.version === version);
        const acceptedByMe = (agreementId: number, version: number) =>
            acceptances.some((a) => a.agreement.id === agreementId && a.version === version);

        const pending: PendingItem[] = [];
        const waiting: WaitingItem[] = [];
        const appointments: Appointment[] = [];
        const horizon = now.getTime() + APPOINTMENT_WINDOW_MS;
        const today = calendarDayOf(now);

        for (const agreement of agreements) {
            const current = versionOf(agreement.id, agreement.currentVersion);
            if (!current) continue;
            const other = agreement.provider.id === memberId ? agreement.receiver : agreement.provider;
            const counterpart = displayName(other);
            const listing = agreement.listing.title;
            const service = serviceFor(current, memberId);
            const slot = current.startDateTime ? slotOf(current.startDateTime) : undefined;
            const mode = current.modality;
            const hours = minutesToHours(service.expectedMinutes);
            const awaitingMe =
                agreement.status === AgreementStatus.PROPOSED && !acceptedByMe(agreement.id, agreement.currentVersion);

            if (agreement.status === AgreementStatus.PROPOSED) {
                if (awaitingMe) {
                    pending.push({
                        id: `proposal-${agreement.id}`,
                        kind: 'proposal',
                        counterpart,
                        listing,
                        since: current.createdAt.toISOString(),
                        due: slot?.day,
                        version: current.version,
                        slot,
                        mode,
                        hours,
                        change: changeBetween(versionOf(agreement.id, current.version - 1), current, memberId),
                    });
                } else {
                    waiting.push({ id: `proposal-${agreement.id}`, kind: 'proposalReview', counterpart, listing, version: current.version });
                }
            }

            const startsAt = current.startDateTime?.getTime();
            const showsAsAppointment = agreement.status === AgreementStatus.ACTIVE || awaitingMe;
            if (slot && startsAt !== undefined && showsAsAppointment && slot.day >= today && startsAt <= horizon) {
                const performs = current.services.find((s) => s.performerId === memberId);
                appointments.push({
                    id: `agreement-${agreement.id}`,
                    slot,
                    title: listing,
                    shortTitle: shortTitleOf(listing),
                    counterpart,
                    mode,
                    hours: minutesToHours((performs ?? service).expectedMinutes),
                    direction: performs ? 'give' : 'receive',
                    status: awaitingMe ? 'awaitingYou' : 'confirmed',
                });
            }

            for (const obligation of obligations.filter((o) => o.exchange.agreement.id === agreement.id)) {
                const base = { counterpart, listing, hours: minutesToHours(obligation.expectedMinutes) };
                if (obligation.status === ObligationStatus.MARKED_COMPLETED && obligation.recipient.id === memberId) {
                    pending.push({
                        ...base,
                        id: `confirm-${obligation.id}`,
                        kind: 'confirmExchange',
                        since: (obligation.markedCompletedAt ?? now).toISOString(),
                        direction: 'received',
                    });
                }
                const started = current.startDateTime ? current.startDateTime <= now : true;
                if (obligation.status === ObligationStatus.PENDING && obligation.performer.id === memberId && started) {
                    pending.push({
                        ...base,
                        id: `done-${obligation.id}`,
                        kind: 'confirmExchange',
                        since: (current.startDateTime ?? obligation.exchange.startedAt).toISOString(),
                        direction: 'gave',
                    });
                }
            }
        }

        appointments.sort((a, b) => `${a.slot.day}T${a.slot.time}`.localeCompare(`${b.slot.day}T${b.slot.time}`));
        return { pending, waiting, appointments };
    }
}
