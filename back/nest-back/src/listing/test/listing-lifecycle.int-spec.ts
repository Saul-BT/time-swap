import { DataSource } from 'typeorm';
import { createListing, createUser } from '../../../test/support/fixtures';
import { createTestDataSource } from '../../../test/support/test-database';
import { DAY_MS } from '../../common/config/domain-config';
import type { UserActiveInterface } from '../../common/interfaces/user-active.interface';
import { calendarDayOf } from '../../common/time/member-calendar';
import type { MemberNotice } from '../../notices/member-notice';
import { MemberNotices } from '../../notices/member-notices.service';
import { Listing } from '../entities/listing.entity';
import { ListingStatus } from '../enums/listing-status.enum';
import { acceptsContact } from '../listing-availability';
import { ListingService } from '../listing.service';

describe('Listing lifecycle (Postgres)', () => {
    let dataSource: DataSource;
    let service: ListingService;
    let notices: MemberNotice[];

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        const bus = new MemberNotices();
        bus.subscribe((notice) => notices.push(notice));
        service = new ListingService(dataSource.getRepository(Listing), null as never, null as never, bus);
    });

    beforeEach(() => {
        notices = [];
    });

    afterAll(() => dataSource.destroy());

    const inDays = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS);

    it('summarises my listings in the shape of OwnListingsSummary', async () => {
        const now = new Date();
        const author = await createUser(dataSource, 'Ana');
        const me = { id: author.id } as UserActiveInterface;
        await createListing(dataSource, author, { title: 'Guitarra', expiresAt: inDays(now, 40) });
        await createListing(dataSource, author, { title: 'Móvil', expiresAt: inDays(now, 4) });
        await createListing(dataSource, author, { title: 'Declaración', status: ListingStatus.PAUSED, expiresAt: inDays(now, 30) });
        await createListing(dataSource, author, { title: 'Caducado', expiresAt: inDays(now, -1) });
        await createListing(dataSource, author, { title: 'Retirado', status: ListingStatus.WITHDRAWN });

        const { listings, summary } = await service.mine(me, now);

        expect(summary).toEqual({
            active: 2,
            expiring: [{ title: 'Móvil', on: calendarDayOf(inDays(now, 4)) }],
            paused: [{ title: 'Declaración' }],
        });
        expect(listings.map((l) => [l.title, l.status])).toEqual(
            expect.arrayContaining([
                ['Caducado', ListingStatus.EXPIRED],
                ['Declaración', ListingStatus.PAUSED],
            ]),
        );
        expect(listings.map((l) => l.title)).not.toContain('Retirado');
    });

    it('renews an expired listing back to active with a new deadline', async () => {
        const now = new Date();
        const author = await createUser(dataSource, 'Ana');
        const listing = await createListing(dataSource, author, { expiresAt: inDays(now, -2) });
        expect(acceptsContact(listing, now)).toBe(false);

        const renewed = await service.renew({ id: author.id } as UserActiveInterface, listing.id, now);

        expect(renewed.status).toBe(ListingStatus.ACTIVE);
        expect(renewed.expiresAt).toEqual(inDays(now, 60));
    });

    it('pauses and resumes, and will not resume once expired', async () => {
        const now = new Date();
        const author = await createUser(dataSource, 'Ana');
        const me = { id: author.id } as UserActiveInterface;
        const listing = await createListing(dataSource, author, { expiresAt: inDays(now, 1) });

        await expect(service.pause(me, listing.id, now)).resolves.toMatchObject({ status: ListingStatus.PAUSED });
        await expect(service.resume(me, listing.id, inDays(now, 2))).rejects.toThrow('renew it instead');
        await expect(service.resume(me, listing.id, now)).resolves.toMatchObject({ status: ListingStatus.ACTIVE });
    });

    it('does not let another member change my listing', async () => {
        const author = await createUser(dataSource, 'Ana');
        const other = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, author, { expiresAt: inDays(new Date(), 5) });

        await expect(service.pause({ id: other.id } as UserActiveInterface, listing.id)).rejects.toThrow('not found');
    });
});
