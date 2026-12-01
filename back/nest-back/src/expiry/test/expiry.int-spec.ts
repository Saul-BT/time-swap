import { DataSource } from 'typeorm';
import { createListing, createUser } from '../../../test/support/fixtures';
import { createTestDataSource } from '../../../test/support/test-database';
import { DAY_MS } from '../../common/config/domain-config';
import { ContactRequestService } from '../../contact-request/contact-request.service';
import { ContactRequest } from '../../contact-request/entities/contact-request.entity';
import { ContactRequestStatus } from '../../contact-request/enums/contact-request-status.enum';
import { Listing } from '../../listing/entities/listing.entity';
import { ListingStatus } from '../../listing/enums/listing-status.enum';
import { ListingService } from '../../listing/listing.service';
import type { MemberNotice } from '../../notices/member-notice';
import { MemberNotices } from '../../notices/member-notices.service';
import { ExpiryService } from '../expiry.service';

describe('ExpiryService (Postgres)', () => {
    let dataSource: DataSource;
    let expiry: ExpiryService;
    let contactRequests: ContactRequestService;
    let notices: MemberNotice[] = [];

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        const bus = new MemberNotices();
        bus.subscribe((notice) => notices.push(notice));
        contactRequests = new ContactRequestService(dataSource, bus);
        const listings = new ListingService(dataSource.getRepository(Listing), null as never, null as never, bus);
        expiry = new ExpiryService(contactRequests, listings);
    });

    afterAll(() => dataSource.destroy());

    it('expires each due row once, however many times it runs', async () => {
        const now = new Date();
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, owner, { expiresAt: new Date(now.getTime() + 20 * DAY_MS) });
        const pausedListing = await createListing(dataSource, owner, {
            status: ListingStatus.PAUSED,
            expiresAt: new Date(now.getTime() + 3 * DAY_MS),
        });
        const request = await contactRequests.send(sender.id, { listingId: listing.id }, now);
        notices = [];

        const later = new Date(now.getTime() + 15 * DAY_MS);
        const first = await expiry.run(later);
        const second = await expiry.run(new Date(later.getTime() + 60 * 60_000));

        expect(first).toEqual({ contactRequests: 1, listings: 1 });
        expect(second).toEqual({ contactRequests: 0, listings: 0 });
        expect(notices).toEqual([
            expect.objectContaining({ memberId: sender.id, type: 'contactRequest.expired', resourceId: request.id }),
            expect.objectContaining({ memberId: owner.id, type: 'contactRequest.expired', resourceId: request.id }),
            expect.objectContaining({ memberId: owner.id, type: 'listing.expired', resourceId: pausedListing.id }),
        ]);
        expect((await dataSource.getRepository(ContactRequest).findOneByOrFail({ id: request.id })).status).toBe(
            ContactRequestStatus.EXPIRED,
        );
        expect((await dataSource.getRepository(Listing).findOneByOrFail({ id: listing.id })).status).toBe(
            ListingStatus.ACTIVE,
        );
    });

    it('leaves rows that are not due yet', async () => {
        notices = [];
        await expect(expiry.run(new Date())).resolves.toEqual({ contactRequests: 0, listings: 0 });
        expect(notices).toEqual([]);
    });
});
