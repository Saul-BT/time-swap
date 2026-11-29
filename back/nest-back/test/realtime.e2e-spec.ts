import { INestApplication } from '@nestjs/common';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ContactRequestModule } from '../src/contact-request/contact-request.module';
import { ConversationModule } from '../src/conversation/conversation.module';
import { MeModule } from '../src/me/me.module';
import type { ContactRequestOutputDto } from '../src/contact-request/dto-outputs/contact-request.output.dto';
import type { MemberNotice } from '../src/notices/member-notice';
import { NOTICES_NAMESPACE, SESSION_EXPIRED } from '../src/realtime/realtime.gateway';
import { RealtimeModule } from '../src/realtime/realtime.module';
import type { User } from '../src/user/entities/user.entity';
import { createListing, createUser } from './support/fixtures';
import { bearer, createTestApp } from './support/test-app';

describe('Realtime notices (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let url: string;
    const sockets: Socket[] = [];

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp([ContactRequestModule, ConversationModule, RealtimeModule, MeModule]));
        await app.listen(0);
        url = `${await app.getUrl()}${NOTICES_NAMESPACE}`.replace('[::1]', 'localhost');
    });

    afterEach(() => {
        for (const socket of sockets.splice(0)) socket.disconnect();
    });

    afterAll(() => app.close());

    function connect(token?: string): Promise<Socket> {
        const socket = io(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
        sockets.push(socket);
        return new Promise((resolve, reject) => {
            socket.on('connect', () => setTimeout(() => (socket.connected ? resolve(socket) : reject(new Error('dropped'))), 100));
            socket.on('connect_error', reject);
        });
    }

    function collect(socket: Socket): MemberNotice[] {
        const received: MemberNotice[] = [];
        socket.onAny((_type: string, notice: MemberNotice) => received.push(notice));
        return received;
    }

    const tokenOf = (user: User) => bearer(app, user).replace('Bearer ', '');

    it('notifies the recipient only, and the client rereads by HTTP after reconnecting', async () => {
        const owner = await createUser(dataSource, 'Ana');
        const sender = await createUser(dataSource, 'Beto');
        const stranger = await createUser(dataSource, 'Carla');
        const listing = await createListing(dataSource, owner, { title: 'Huerto urbano' });

        const ownerSocket = await connect(tokenOf(owner));
        const strangerSocket = await connect(tokenOf(stranger));
        const senderSocket = await connect(tokenOf(sender));
        const toOwner = collect(ownerSocket);
        const toStranger = collect(strangerSocket);
        const toSender = collect(senderSocket);
        const received = new Promise<MemberNotice>((resolve) => ownerSocket.once('contactRequest.received', resolve));

        const sent: { body: ContactRequestOutputDto } = await request(app.getHttpServer())
            .post('/api/v1/contact-request')
            .set('Authorization', bearer(app, sender))
            .send({ listingId: listing.id })
            .expect(201);

        await expect(received).resolves.toEqual({
            type: 'contactRequest.received',
            resourceId: sent.body.id,
            counterpart: 'Beto',
            listing: 'Huerto urbano',
        });
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(toOwner).toHaveLength(1);
        expect(toStranger).toEqual([]);
        expect(toSender).toEqual([]);

        ownerSocket.disconnect();
        await connect(tokenOf(owner));
        const reread = await request(app.getHttpServer())
            .get('/api/v1/contact-request/received')
            .set('Authorization', bearer(app, owner))
            .expect(200);
        expect(reread.body).toEqual([expect.objectContaining({ id: sent.body.id })]);
    });

    it('opens the socket with a short-lived ticket that is useless over HTTP', async () => {
        const member = await createUser(dataSource, 'Dani');
        const issued = await request(app.getHttpServer())
            .post('/api/v1/me/realtime-ticket')
            .set('Authorization', bearer(app, member))
            .expect(201);
        const { ticket } = issued.body as { ticket: string };

        await expect(connect(ticket)).resolves.toBeDefined();
        await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${ticket}`).expect(401);
    });

    it('drops a socket without a valid token', async () => {
        const socket = io(url, { auth: { token: 'nope' }, transports: ['websocket'], reconnection: false });
        sockets.push(socket);

        const expired = new Promise<void>((resolve) => socket.on(SESSION_EXPIRED, () => resolve()));
        const disconnected = new Promise<void>((resolve) => socket.on('disconnect', () => resolve()));

        await expect(Promise.all([expired, disconnected])).resolves.toBeDefined();
    });
});
