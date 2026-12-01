import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { HomeModule } from '../src/home/home.module';
import type { MemberHome } from '../src/home/member-home.types';
import { createListing, createUser } from './support/fixtures';
import { bearer, createTestApp } from './support/test-app';

describe('GET /me/home (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp([HomeModule]));
    });

    afterAll(() => app.close());

    const homeOf = async (user: Parameters<typeof bearer>[1]): Promise<MemberHome> =>
        (await request(app.getHttpServer()).get('/api/v1/me/home').set('Authorization', bearer(app, user)).expect(200))
            .body as MemberHome;

    it('shows the first steps to a new member, derived from their data', async () => {
        const newcomer = await createUser(dataSource, 'Nuria del Río', { postalCode: '28012' });

        expect(await homeOf(newcomer)).toMatchObject({
            member: { name: 'Nuria del Río', initials: 'NR', emailVerified: true },
            balanceHours: 0,
            pending: [],
            ownListings: { active: 0, expiring: [], paused: [] },
            firstSteps: { done: ['area'] },
            sync: { status: 'upToDate' },
        });
    });

    it('lists a received request as pending and the sent one as waiting', async () => {
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, owner, { title: 'Huerto urbano' });
        await request(app.getHttpServer())
            .post('/api/v1/contact-request')
            .set('Authorization', bearer(app, sender))
            .send({ listingId: listing.id })
            .expect(201);

        const ownerHome = await homeOf(owner);
        expect(ownerHome.pending).toEqual([
            expect.objectContaining({ kind: 'contactRequest', counterpart: 'Beto', listing: 'Huerto urbano' }),
        ]);
        expect(ownerHome.firstSteps).toBeUndefined();
        expect(ownerHome.ownListings.active).toBe(1);
        expect((await homeOf(sender)).waiting).toEqual([expect.objectContaining({ kind: 'sentRequest', counterpart: 'Ana' })]);
    });
});
