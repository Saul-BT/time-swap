import { DataSource } from 'typeorm';
import { createListing, createUser } from '../../../test/support/fixtures';
import { createTestDataSource } from '../../../test/support/test-database';
import { DAY_MS } from '../../common/config/domain-config';
import { ContactPermissionService } from '../../conversation/contact-permission.service';
import { ConversationService } from '../../conversation/conversation.service';
import { Conversation } from '../../conversation/entities/conversation.entity';
import { Message } from '../../conversation/entities/message.entity';
import { Listing } from '../../listing/entities/listing.entity';
import { ListingStatus } from '../../listing/enums/listing-status.enum';
import type { MemberNotice } from '../../notices/member-notice';
import { MemberNotices } from '../../notices/member-notices.service';
import type { UserActiveInterface } from '../../common/interfaces/user-active.interface';
import type { User } from '../../user/entities/user.entity';
import { ContactRequestService } from '../contact-request.service';
import { ContactRequest } from '../entities/contact-request.entity';
import { ContactRequestStatus } from '../enums/contact-request-status.enum';

const asUser = (user: User) => ({ id: user.id }) as UserActiveInterface;

describe('ContactRequestService (Postgres)', () => {
    let dataSource: DataSource;
    let service: ContactRequestService;
    let conversations: ConversationService;
    let notices: MemberNotice[];

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        const bus = new MemberNotices();
        bus.subscribe((notice) => notices.push(notice));
        service = new ContactRequestService(dataSource, bus);
        conversations = new ConversationService(
            dataSource.getRepository(Conversation),
            dataSource.getRepository(Message),
            dataSource.getRepository(Listing),
            new ContactPermissionService(service),
            bus,
        );
    });

    beforeEach(() => {
        notices = [];
    });

    afterAll(() => dataSource.destroy());

    async function pair() {
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, owner);
        return { owner, sender, listing };
    }

    it('opens the conversation only after the request is accepted', async () => {
        const { owner, sender, listing } = await pair();

        await expect(conversations.open({ listingId: listing.id }, asUser(sender))).rejects.toThrow('Contact request');

        const request = await service.send(sender.id, { listingId: listing.id, message: 'Hola' });
        expect(request).toMatchObject({ status: 'pending', recipient: { id: owner.id }, message: 'Hola' });
        expect(notices).toEqual([expect.objectContaining({ memberId: owner.id, type: 'contactRequest.received' })]);

        await service.accept(owner.id, request.id);
        expect(notices.at(-1)).toMatchObject({ memberId: sender.id, type: 'contactRequest.accepted', counterpart: 'Ana' });

        const conversation = await conversations.open({ listingId: listing.id }, asUser(sender));
        expect(conversation).toMatchObject({ listingId: listing.id, owner: { id: owner.id } });
    });

    it('never accepts a request past its deadline, even while its status still says pending', async () => {
        const { owner, sender, listing } = await pair();
        const sentAt = new Date(Date.now() - 15 * DAY_MS);
        const request = await service.send(sender.id, { listingId: listing.id }, sentAt);
        const stored = await dataSource.getRepository(ContactRequest).findOneByOrFail({ id: request.id });
        expect(stored.status).toBe(ContactRequestStatus.PENDING);

        await expect(service.accept(owner.id, request.id)).rejects.toThrow('EXPIRED');

        const after = await dataSource.getRepository(ContactRequest).findOneByOrFail({ id: request.id });
        expect(after.status).toBe(ContactRequestStatus.EXPIRED);
        expect(await service.received(owner.id)).toEqual([]);
    });

    it('closes the way for good at the third rejection', async () => {
        const { owner, sender, listing } = await pair();
        const start = Date.now() - 100 * DAY_MS;

        for (let attempt = 0; attempt < 3; attempt += 1) {
            const at = new Date(start + attempt * 31 * DAY_MS);
            const request = await service.send(sender.id, { listingId: listing.id }, at);
            await service.reject(owner.id, request.id, at);
        }

        await expect(service.send(sender.id, { listingId: listing.id })).rejects.toThrow(
            'You cannot send more requests to this person',
        );
    });

    it('waits 30 days after a rejection and says nothing about why', async () => {
        const { owner, sender, listing } = await pair();
        const rejectedAt = new Date(Date.now() - 10 * DAY_MS);
        const request = await service.send(sender.id, { listingId: listing.id }, rejectedAt);
        await service.reject(owner.id, request.id, rejectedAt);

        await expect(service.send(sender.id, { listingId: listing.id })).rejects.toMatchObject({
            response: { code: 'CONTACT_UNAVAILABLE' },
        });
        await expect(
            service.send(sender.id, { listingId: listing.id }, new Date(rejectedAt.getTime() + 31 * DAY_MS)),
        ).resolves.toMatchObject({ status: 'pending' });
    });

    it('lets the sender retry once after an expiry, which does not count as a rejection', async () => {
        const { sender, listing } = await pair();
        const first = new Date(Date.now() - 40 * DAY_MS);
        await service.send(sender.id, { listingId: listing.id }, first);
        await service.send(sender.id, { listingId: listing.id }, new Date(first.getTime() + 15 * DAY_MS));

        await expect(
            service.send(sender.id, { listingId: listing.id }, new Date(first.getTime() + 30 * DAY_MS)),
        ).rejects.toMatchObject({ response: { code: 'CONTACT_UNAVAILABLE' } });
    });

    it('keeps one pending request per pair, in either direction', async () => {
        const { owner, sender, listing } = await pair();
        await service.send(sender.id, { listingId: listing.id });
        await expect(service.send(sender.id, { listingId: listing.id })).rejects.toMatchObject({
            response: { code: 'ALREADY_PENDING' },
        });

        const senderListing = await createListing(dataSource, sender);
        await expect(service.send(owner.id, { listingId: senderListing.id })).rejects.toMatchObject({
            response: { code: 'INCOMING_PENDING' },
        });
    });

    it('lets only one of two simultaneous sends through', async () => {
        const { sender, listing } = await pair();

        const results = await Promise.allSettled([
            service.send(sender.id, { listingId: listing.id }),
            service.send(sender.id, { listingId: listing.id }),
        ]);

        expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    });

    it('caps a member at 10 requests a day and tells them when it frees', async () => {
        const sender = await createUser(dataSource, 'Dani');
        const now = new Date();
        for (let i = 0; i < 10; i += 1) {
            const listing = await createListing(dataSource, await createUser(dataSource, `Owner${i}`));
            await service.send(sender.id, { listingId: listing.id }, new Date(now.getTime() - (10 - i) * 60_000));
        }
        const listing = await createListing(dataSource, await createUser(dataSource, 'Eva'));

        await expect(service.send(sender.id, { listingId: listing.id }, now)).rejects.toMatchObject({
            response: { code: 'DAILY_LIMIT', retryAt: new Date(now.getTime() - 10 * 60_000 + DAY_MS).toISOString() },
        });
    });

    it('refuses requests on a paused listing', async () => {
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, owner, { status: ListingStatus.PAUSED });

        await expect(service.send(sender.id, { listingId: listing.id })).rejects.toThrow('Listing not available');
    });

    it('lets the sender withdraw and tells the recipient', async () => {
        const { owner, sender, listing } = await pair();
        const request = await service.send(sender.id, { listingId: listing.id });

        await expect(service.withdraw(owner.id, request.id)).rejects.toThrow('not found');
        await expect(service.withdraw(sender.id, request.id)).resolves.toMatchObject({ status: 'withdrawn' });
        expect(notices.at(-1)).toMatchObject({ memberId: owner.id, type: 'contactRequest.withdrawn' });
    });
});
