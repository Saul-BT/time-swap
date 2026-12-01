import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ContactRequestModule } from '../src/contact-request/contact-request.module';
import type { ContactRequestOutputDto } from '../src/contact-request/dto-outputs/contact-request.output.dto';
import { ConversationModule } from '../src/conversation/conversation.module';
import { createListing, createUser } from './support/fixtures';
import { bearer, createTestApp } from './support/test-app';

describe('Contact request → conversation (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp([ContactRequestModule, ConversationModule]));
    });

    afterAll(() => app.close());

    it('creates, accepts and then opens the conversation', async () => {
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const listing = await createListing(dataSource, owner);
        const http = request(app.getHttpServer());

        await http
            .post('/api/v1/conversation/open')
            .set('Authorization', bearer(app, sender))
            .send({ listingId: listing.id })
            .expect(403);

        const sent: { body: ContactRequestOutputDto } = await http
            .post('/api/v1/contact-request')
            .set('Authorization', bearer(app, sender))
            .send({ listingId: listing.id, message: '¿Hablamos?' })
            .expect(201);

        const received = await http.get('/api/v1/contact-request/received').set('Authorization', bearer(app, owner)).expect(200);
        expect(received.body).toEqual([expect.objectContaining({ id: sent.body.id, message: '¿Hablamos?' })]);

        await http
            .post(`/api/v1/contact-request/${sent.body.id}/accept`)
            .set('Authorization', bearer(app, sender))
            .expect(404);
        await http
            .post(`/api/v1/contact-request/${sent.body.id}/accept`)
            .set('Authorization', bearer(app, owner))
            .expect(201)
            .expect((res: { body: ContactRequestOutputDto }) => expect(res.body.status).toBe('accepted'));

        const conversation = await http
            .post('/api/v1/conversation/open')
            .set('Authorization', bearer(app, sender))
            .send({ listingId: listing.id })
            .expect(201);
        expect(conversation.body).toMatchObject({ listingId: listing.id, owner: { id: owner.id } });
    });
});
