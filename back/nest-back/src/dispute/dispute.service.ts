import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Exchange } from '../agreement/entities/exchange.entity';
import { ExchangeStatus } from '../agreement/enums/exchange-status.enum';
import { DAY_MS } from '../common/config/domain-config';
import { MemberNotices } from '../notices/member-notices.service';
import { displayName } from '../user/member-identity';
import { OpenDisputeDto } from './dto/open-dispute.dto';
import { Dispute } from './entities/dispute.entity';
import { DisputeStatus, UNRESOLVED_DISPUTE } from './enums/dispute-status.enum';

/** Days the other member has to answer. Override with `DISPUTE_RESPONSE_DAYS`. */
export function disputeResponseMs(): number {
    const days = Number(process.env.DISPUTE_RESPONSE_DAYS);
    return (Number.isFinite(days) && days > 0 ? days : 7) * DAY_MS;
}

export type DisputeOutput = {
    id: number;
    exchangeId: number;
    openedById: number;
    reason: string;
    description: string;
    status: DisputeStatus;
    createdAt: Date;
    responseDueAt: Date;
};

export type OpenDisputeItem = { disputeId: number; counterpart: string; listing: string; since: Date; dueAt: Date };

const RELATIONS = { exchange: { agreement: { provider: true, receiver: true, listing: true } }, openedBy: true } as const;

@Injectable()
export class DisputeService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly notices: MemberNotices,
    ) {}

    async open(userId: number, dto: OpenDisputeDto, now = new Date()): Promise<DisputeOutput> {
        const id = await this.dataSource.transaction(async (manager) => {
            const exchange = await manager.findOne(Exchange, {
                where: { id: dto.exchangeId },
                relations: { agreement: { provider: true, receiver: true } },
            });
            const agreement = exchange?.agreement;
            if (!exchange || !agreement || (agreement.provider.id !== userId && agreement.receiver.id !== userId)) {
                throw new NotFoundException('Exchange not found');
            }
            const locked = await manager.findOneOrFail(Exchange, { where: { id: exchange.id }, lock: { mode: 'pessimistic_write' } });
            // Un intercambio ya liquidado o ya disputado no admite otra disputa
            if (locked.status !== ExchangeStatus.ACTIVE) throw new ConflictException('Exchange cannot be disputed');

            await manager.update(Exchange, { id: exchange.id }, { status: ExchangeStatus.DISPUTED });
            const saved = await manager.save(
                manager.create(Dispute, {
                    exchange: { id: exchange.id },
                    openedBy: { id: userId },
                    reason: dto.reason,
                    description: dto.description,
                    status: DisputeStatus.OPEN,
                    createdAt: now,
                    responseDueAt: new Date(now.getTime() + disputeResponseMs()),
                }),
            );
            return saved.id;
        });

        const dispute = await this.dataSource.manager.findOneOrFail(Dispute, { where: { id }, relations: RELATIONS });
        const { provider, receiver, listing } = dispute.exchange.agreement;
        const other = provider.id === userId ? receiver : provider;
        this.notices.publish([
            { memberId: other.id, type: 'dispute.opened', resourceId: id, counterpart: displayName(dispute.openedBy), listing: listing.title },
        ]);
        return this.toOutput(dispute);
    }

    async findOne(userId: number, id: number): Promise<DisputeOutput> {
        const dispute = await this.dataSource.manager.findOne(Dispute, { where: { id }, relations: RELATIONS });
        const agreement = dispute?.exchange.agreement;
        if (!dispute || !agreement || (agreement.provider.id !== userId && agreement.receiver.id !== userId)) {
            throw new NotFoundException('Dispute not found');
        }
        return this.toOutput(dispute);
    }

    /** Unresolved disputes the member is part of, whoever opened them. */
    async unresolvedFor(memberId: number): Promise<OpenDisputeItem[]> {
        const disputes = await this.dataSource.manager.find(Dispute, {
            where: [
                { status: In(UNRESOLVED_DISPUTE), exchange: { agreement: { provider: { id: memberId } } } },
                { status: In(UNRESOLVED_DISPUTE), exchange: { agreement: { receiver: { id: memberId } } } },
            ],
            relations: RELATIONS,
            order: { responseDueAt: 'ASC' },
        });
        return disputes.map((d) => {
            const { provider, receiver, listing } = d.exchange.agreement;
            return {
                disputeId: d.id,
                counterpart: displayName(provider.id === memberId ? receiver : provider),
                listing: listing.title,
                since: d.createdAt,
                dueAt: d.responseDueAt,
            };
        });
    }

    private toOutput(d: Dispute): DisputeOutput {
        return {
            id: d.id,
            exchangeId: d.exchange.id,
            openedById: d.openedBy.id,
            reason: d.reason,
            description: d.description,
            status: d.status,
            createdAt: d.createdAt,
            responseDueAt: d.responseDueAt,
        };
    }
}
