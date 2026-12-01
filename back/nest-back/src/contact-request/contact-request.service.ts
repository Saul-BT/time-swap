import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In, MoreThan } from 'typeorm';
import { contactRequestTtlMs, DAY_MS } from '../common/config/domain-config';
import { Listing } from '../listing/entities/listing.entity';
import { acceptsContact } from '../listing/listing-availability';
import type { MemberNotice, MemberNoticeType } from '../notices/member-notice';
import { MemberNotices } from '../notices/member-notices.service';
import { displayName } from '../user/member-identity';
import {
    ContactLimitException,
    ContactRequestConflictException,
    ContactUnavailableException,
} from './contact-request.errors';
import { ContactRequestOutputDto } from './dto-outputs/contact-request.output.dto';
import { SendContactRequestDto } from './dto/send-contact-request.dto';
import { ContactRequest } from './entities/contact-request.entity';
import { ContactRequestStatus } from './enums/contact-request-status.enum';

/** ADR 0018 thresholds. */
export const CONTACT_LIMITS = {
    rejectionCooldownMs: 30 * DAY_MS,
    maxRejections: 3,
    /** After this many expirations in a row the sender cannot ask again. */
    maxConsecutiveExpirations: 2,
    dailySent: 10,
    pendingSent: 20,
} as const;

const RELATIONS = { sender: true, recipient: true, listing: true } as const;

type ExpiredRow = { id: number; senderId: number; recipientId: number; listingId: number };

@Injectable()
export class ContactRequestService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly notices: MemberNotices,
    ) {}

    async send(senderId: number, dto: SendContactRequestDto, now = new Date()): Promise<ContactRequestOutputDto> {
        const listing = await this.dataSource.manager.findOne(Listing, {
            where: { id: dto.listingId },
            relations: { author: true },
        });
        if (!listing || !acceptsContact(listing, now)) throw new NotFoundException('Listing not available');
        const recipientId = listing.author.id;
        if (recipientId === senderId) throw new BadRequestException('You cannot contact your own listing');

        const { id, expired } = await this.dataSource.transaction(async (manager) => {
            await this.lockSenderAndPair(manager, senderId, recipientId);
            const expired = await this.expireDueWith(manager, now, [senderId, recipientId]);

            await this.assertPairOpen(manager, senderId, recipientId, now);
            await this.assertWithinOwnLimits(manager, senderId, now);

            const saved = await manager.save(
                manager.create(ContactRequest, {
                    sender: { id: senderId },
                    recipient: { id: recipientId },
                    listing: { id: listing.id },
                    initialMessage: dto.message ?? null,
                    status: ContactRequestStatus.PENDING,
                    createdAt: now,
                    expiresAt: new Date(now.getTime() + contactRequestTtlMs()),
                }),
            );
            return { id: saved.id, expired };
        });

        const output = await this.getOutput(id, now);
        await this.publishExpired(expired);
        this.notify(output, 'recipient', 'contactRequest.received');
        return output;
    }

    accept(recipientId: number, id: number, now = new Date()): Promise<ContactRequestOutputDto> {
        return this.resolve(id, now, (request) => request.recipient.id === recipientId, ContactRequestStatus.ACCEPTED);
    }

    reject(recipientId: number, id: number, now = new Date()): Promise<ContactRequestOutputDto> {
        return this.resolve(id, now, (request) => request.recipient.id === recipientId, ContactRequestStatus.REJECTED);
    }

    withdraw(senderId: number, id: number, now = new Date()): Promise<ContactRequestOutputDto> {
        return this.resolve(id, now, (request) => request.sender.id === senderId, ContactRequestStatus.WITHDRAWN);
    }

    /** Pending requests the member has to answer, oldest first. */
    async received(memberId: number, now = new Date()): Promise<ContactRequestOutputDto[]> {
        const requests = await this.dataSource.manager.find(ContactRequest, {
            where: { recipient: { id: memberId }, status: ContactRequestStatus.PENDING, expiresAt: MoreThan(now) },
            relations: RELATIONS,
            order: { createdAt: 'ASC' },
        });
        return requests.map((r) => this.toOutput(r, now));
    }

    /** Requests the member sent: pending ones plus those resolved in the last 30 days. */
    async sent(memberId: number, now = new Date()): Promise<ContactRequestOutputDto[]> {
        const since = new Date(now.getTime() - 30 * DAY_MS);
        const requests = await this.dataSource.manager
            .createQueryBuilder(ContactRequest, 'request')
            .innerJoinAndSelect('request.sender', 'sender')
            .innerJoinAndSelect('request.recipient', 'recipient')
            .innerJoinAndSelect('request.listing', 'listing')
            .where('sender.id = :memberId', { memberId })
            .andWhere(
                new Brackets((q) =>
                    q
                        .where('request.status = :pending', { pending: ContactRequestStatus.PENDING })
                        .orWhere('request.resolvedAt >= :since', { since })
                        .orWhere('request.expiresAt >= :since', { since }),
                ),
            )
            .orderBy('request.createdAt', 'DESC')
            .getMany();
        return requests.map((r) => this.toOutput(r, now));
    }

    /** ADR 0003: only an accepted request about this listing opens the conversation. */
    async hasAccepted(senderId: number, recipientId: number, listingId: number): Promise<boolean> {
        return this.dataSource.manager.exists(ContactRequest, {
            where: {
                sender: { id: senderId },
                recipient: { id: recipientId },
                listing: { id: listingId },
                status: ContactRequestStatus.ACCEPTED,
            },
        });
    }

    /**
     * Writes `expired` on every pending request past its deadline and notifies
     * both members. Idempotent: a second run finds nothing left to update.
     */
    async expireDue(now = new Date()): Promise<number> {
        const rows = await this.expireDueWith(this.dataSource.manager, now);
        await this.publishExpired(rows);
        return rows.length;
    }

    private async resolve(
        id: number,
        now: Date,
        mayResolve: (request: ContactRequest) => boolean,
        status: ContactRequestStatus,
    ): Promise<ContactRequestOutputDto> {
        const expired = await this.dataSource.transaction(async (manager) => {
            const request = await manager.findOne(ContactRequest, { where: { id }, relations: { sender: true, recipient: true } });
            if (!request || !mayResolve(request)) throw new NotFoundException('Contact request not found');

            const locked = await manager.findOne(ContactRequest, { where: { id }, lock: { mode: 'pessimistic_write' } });
            if (locked?.status !== ContactRequestStatus.PENDING) throw new ContactRequestConflictException('NOT_PENDING');
            if (locked.expiresAt <= now) return this.expireDueWith(manager, now, [request.sender.id, request.recipient.id]);

            await manager.update(ContactRequest, { id }, { status, resolvedAt: now });
            return null;
        });

        if (expired) {
            await this.publishExpired(expired);
            throw new ContactRequestConflictException('EXPIRED');
        }

        const output = await this.getOutput(id, now);
        if (status === ContactRequestStatus.ACCEPTED) this.notify(output, 'sender', 'contactRequest.accepted');
        if (status === ContactRequestStatus.REJECTED) this.notify(output, 'sender', 'contactRequest.rejected');
        if (status === ContactRequestStatus.WITHDRAWN) this.notify(output, 'recipient', 'contactRequest.withdrawn');
        return output;
    }

    /**
     * Serialises sends from one member (daily and pending limits) and between
     * one pair in either direction (one pending request per pair).
     */
    private async lockSenderAndPair(manager: EntityManager, senderId: number, recipientId: number): Promise<void> {
        const [low, high] = senderId < recipientId ? [senderId, recipientId] : [recipientId, senderId];
        await manager.query(`SELECT pg_advisory_xact_lock(hashtext('contact-request:sender'), $1)`, [senderId]);
        await manager.query(`SELECT pg_advisory_xact_lock(hashtext('contact-request:pair:' || $1 || ':' || $2))`, [low, high]);
    }

    private async assertPairOpen(manager: EntityManager, senderId: number, recipientId: number, now: Date): Promise<void> {
        const pending = await manager.findOne(ContactRequest, {
            where: [
                { sender: { id: senderId }, recipient: { id: recipientId }, status: ContactRequestStatus.PENDING },
                { sender: { id: recipientId }, recipient: { id: senderId }, status: ContactRequestStatus.PENDING },
            ],
            relations: { sender: true },
        });
        if (pending) {
            throw new ContactRequestConflictException(pending.sender.id === senderId ? 'ALREADY_PENDING' : 'INCOMING_PENDING');
        }

        const history = await manager.find(ContactRequest, {
            where: { sender: { id: senderId }, recipient: { id: recipientId } },
            order: { createdAt: 'DESC', id: 'DESC' },
        });
        const rejections = history.filter((r) => r.status === ContactRequestStatus.REJECTED);
        if (rejections.length >= CONTACT_LIMITS.maxRejections) throw new ContactUnavailableException();

        const lastRejectedAt = rejections[0]?.resolvedAt;
        if (lastRejectedAt && now.getTime() - lastRejectedAt.getTime() < CONTACT_LIMITS.rejectionCooldownMs) {
            throw new ContactUnavailableException();
        }

        const recent = history.slice(0, CONTACT_LIMITS.maxConsecutiveExpirations);
        if (
            recent.length === CONTACT_LIMITS.maxConsecutiveExpirations &&
            recent.every((r) => r.status === ContactRequestStatus.EXPIRED)
        ) {
            throw new ContactUnavailableException();
        }
    }

    private async assertWithinOwnLimits(manager: EntityManager, senderId: number, now: Date): Promise<void> {
        const dayAgo = new Date(now.getTime() - DAY_MS);
        const sentToday = await manager.find(ContactRequest, {
            where: { sender: { id: senderId }, createdAt: MoreThan(dayAgo) },
            order: { createdAt: 'ASC' },
            take: CONTACT_LIMITS.dailySent,
        });
        if (sentToday.length >= CONTACT_LIMITS.dailySent) {
            throw new ContactLimitException('DAILY_LIMIT', new Date(sentToday[0].createdAt.getTime() + DAY_MS));
        }

        const pending = await manager.find(ContactRequest, {
            where: { sender: { id: senderId }, status: ContactRequestStatus.PENDING, expiresAt: MoreThan(now) },
            order: { expiresAt: 'ASC' },
            take: CONTACT_LIMITS.pendingSent,
        });
        if (pending.length >= CONTACT_LIMITS.pendingSent) {
            throw new ContactLimitException('PENDING_LIMIT', pending[0].expiresAt);
        }
    }

    private async expireDueWith(manager: EntityManager, now: Date, pair?: [number, number]): Promise<ExpiredRow[]> {
        const query = manager
            .createQueryBuilder()
            .update(ContactRequest)
            .set({ status: ContactRequestStatus.EXPIRED, resolvedAt: () => '"expiresAt"' })
            .where('status = :pending', { pending: ContactRequestStatus.PENDING })
            .andWhere('"expiresAt" <= :now', { now });
        if (pair) {
            query.andWhere('"senderId" IN (:...pair) AND "recipientId" IN (:...pair)', { pair });
        }
        const result = await query.returning(['id', 'senderId', 'recipientId', 'listingId']).execute();
        return (result.raw as ExpiredRow[]) ?? [];
    }

    private async publishExpired(rows: readonly ExpiredRow[]): Promise<void> {
        if (rows.length === 0) return;
        const requests = await this.dataSource.manager.find(ContactRequest, {
            where: { id: In(rows.map((r) => r.id)) },
            relations: RELATIONS,
        });
        const notices: MemberNotice[] = requests.flatMap((r) => [
            this.noticeFor(r, 'sender', 'contactRequest.expired'),
            this.noticeFor(r, 'recipient', 'contactRequest.expired'),
        ]);
        this.notices.publish(notices);
    }

    private notify(output: ContactRequestOutputDto, to: 'sender' | 'recipient', type: MemberNoticeType): void {
        const other = to === 'sender' ? output.recipient : output.sender;
        this.notices.publish([
            { memberId: output[to].id, type, resourceId: output.id, counterpart: other.name, listing: output.listing.title },
        ]);
    }

    private noticeFor(request: ContactRequest, to: 'sender' | 'recipient', type: MemberNoticeType): MemberNotice {
        const other = to === 'sender' ? request.recipient : request.sender;
        return {
            memberId: request[to].id,
            type,
            resourceId: request.id,
            counterpart: displayName(other),
            listing: request.listing.title,
        };
    }

    private async getOutput(id: number, now: Date): Promise<ContactRequestOutputDto> {
        const request = await this.dataSource.manager.findOneOrFail(ContactRequest, { where: { id }, relations: RELATIONS });
        return this.toOutput(request, now);
    }

    private toOutput(request: ContactRequest, now: Date): ContactRequestOutputDto {
        const status =
            request.status === ContactRequestStatus.PENDING && request.expiresAt <= now
                ? ContactRequestStatus.EXPIRED
                : request.status;
        return {
            id: request.id,
            status,
            listing: { id: request.listing.id, title: request.listing.title },
            sender: { id: request.sender.id, name: displayName(request.sender) },
            recipient: { id: request.recipient.id, name: displayName(request.recipient) },
            message: request.initialMessage,
            createdAt: request.createdAt,
            expiresAt: request.expiresAt,
            resolvedAt: request.resolvedAt,
        };
    }
}
