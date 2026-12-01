import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgreementHomeService } from '../agreement/agreement-home.service';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { calendarDayOf } from '../common/time/member-calendar';
import { ContactRequestService } from '../contact-request/contact-request.service';
import { ContactRequest } from '../contact-request/entities/contact-request.entity';
import { ContactRequestStatus } from '../contact-request/enums/contact-request-status.enum';
import { ConversationService } from '../conversation/conversation.service';
import { DisputeService } from '../dispute/dispute.service';
import { minutesToHours } from '../ledger/ledger.constants';
import { LedgerService } from '../ledger/ledger.service';
import { Listing } from '../listing/entities/listing.entity';
import { ListingService } from '../listing/listing.service';
import { ReviewService } from '../review/review.service';
import { User } from '../user/entities/user.entity';
import { UserService } from '../user/user.service';
import type { FirstStepId, MemberHome, PendingItem, WaitingItem } from './member-home.types';

/** Builds the member home from each context's own service. */
@Injectable()
export class MemberHomeService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly users: UserService,
        private readonly ledger: LedgerService,
        private readonly contactRequests: ContactRequestService,
        private readonly conversations: ConversationService,
        private readonly agreements: AgreementHomeService,
        private readonly reviews: ReviewService,
        private readonly disputes: DisputeService,
        private readonly listings: ListingService,
    ) {}

    async forMember(member: UserActiveInterface, now = new Date()): Promise<MemberHome> {
        const id = member.id;
        const [identity, balance, received, sent, unread, agreements, toReview, disputes, own] = await Promise.all([
            this.users.getMemberIdentity(id),
            this.ledger.balanceMinutes(id),
            this.contactRequests.received(id, now),
            this.contactRequests.sent(id, now),
            this.conversations.unreadFor(id),
            this.agreements.forMember(id, now),
            this.reviews.pendingFor(id),
            this.disputes.unresolvedFor(id),
            this.listings.mine(member, now),
        ]);

        const pending: PendingItem[] = [
            ...disputes.map((d): PendingItem => ({
                id: `dispute-${d.disputeId}`,
                kind: 'dispute',
                counterpart: d.counterpart,
                listing: d.listing,
                since: d.since.toISOString(),
                due: calendarDayOf(d.dueAt),
            })),
            ...received.map((r): PendingItem => ({
                id: `contact-${r.id}`,
                kind: 'contactRequest',
                counterpart: r.sender.name,
                listing: r.listing.title,
                since: r.createdAt.toISOString(),
                due: calendarDayOf(r.expiresAt),
            })),
            ...agreements.pending,
            ...unread.map((u): PendingItem => ({
                id: `messages-${u.conversationId}`,
                kind: 'messages',
                counterpart: u.counterpart,
                listing: u.listingTitle,
                since: u.since.toISOString(),
                unread: u.unread,
                excerpt: u.excerpt,
            })),
            ...toReview.map((r): PendingItem => ({
                id: `rating-${r.exchangeId}`,
                kind: 'rating',
                counterpart: r.counterpart,
                listing: r.listing,
                since: r.since.toISOString(),
            })),
        ];

        const waiting: WaitingItem[] = [
            ...sent
                .filter((r) => r.status === ContactRequestStatus.PENDING)
                .map((r): WaitingItem => ({
                    id: `contact-${r.id}`,
                    kind: 'sentRequest',
                    counterpart: r.recipient.name,
                    since: r.createdAt.toISOString(),
                    expiresOn: calendarDayOf(r.expiresAt),
                })),
            ...agreements.waiting,
        ];

        const home: MemberHome = {
            member: identity,
            balanceHours: minutesToHours(balance),
            unreadMessages: unread.reduce((total, u) => total + u.unread, 0),
            pending,
            waiting,
            appointments: agreements.appointments,
            ownListings: own.summary,
            sync: { status: 'upToDate', lastSyncedAt: now.toISOString() },
        };

        const busy = pending.length + waiting.length + home.appointments.length > 0;
        if (!busy) {
            const done = await this.firstStepsDone(id);
            if (done.length < 3) home.firstSteps = { done };
        }
        return home;
    }

    /** Derived from data; there is no "onboarding" state to keep in sync. */
    private async firstStepsDone(memberId: number): Promise<FirstStepId[]> {
        const em = this.dataSource.manager;
        const [user, published, asked] = await Promise.all([
            em.findOneBy(User, { id: memberId }),
            em.existsBy(Listing, { author: { id: memberId } }),
            em.existsBy(ContactRequest, { sender: { id: memberId } }),
        ]);
        const done: FirstStepId[] = [];
        if (user?.postalCode?.trim()) done.push('area');
        if (published) done.push('publish');
        if (asked) done.push('discover');
        return done;
    }
}
