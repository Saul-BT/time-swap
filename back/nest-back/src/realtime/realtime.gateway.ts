import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { MemberNotices } from '../notices/member-notices.service';

export const NOTICES_NAMESPACE = '/notices';

/** Sent right before the server drops a socket whose access token expired. */
export const SESSION_EXPIRED = 'session.expired';

const roomOf = (memberId: number) => `member:${memberId}`;

/** Longest timer Node accepts; longer tokens just get checked again on reconnect. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * ADR 0017: the socket only says "this changed"; the client rereads by HTTP.
 * Clients cannot join rooms: each socket sits only in its own member room, so a
 * notice reaches exactly the members its publisher chose (ADR 0003).
 */
@WebSocketGateway({
    namespace: NOTICES_NAMESPACE,
    cors: { origin: process.env.URL_DOMAIN || 'http://localhost:3000', credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(RealtimeGateway.name);
    private readonly expiryTimers = new Map<string, NodeJS.Timeout>();
    private unsubscribe?: () => void;

    @WebSocketServer()
    private readonly server!: Server;

    constructor(
        private readonly jwtService: JwtService,
        private readonly notices: MemberNotices,
    ) {}

    onModuleInit(): void {
        this.unsubscribe = this.notices.subscribe(({ memberId, ...notice }) => {
            this.server.to(roomOf(memberId)).emit(notice.type, notice);
        });
    }

    onModuleDestroy(): void {
        this.unsubscribe?.();
        for (const timer of this.expiryTimers.values()) clearTimeout(timer);
    }

    async handleConnection(client: Socket): Promise<void> {
        const token = tokenOf(client);
        try {
            if (!token) throw new Error('missing token');
            const payload = await this.jwtService.verifyAsync<UserActiveInterface & { exp?: number }>(token, {
                secret: process.env.JWT_SECRET,
            });
            if (!payload.validated) throw new Error('not validated');

            await client.join(roomOf(payload.id));
            if (payload.exp) this.expireAt(client, payload.exp * 1000);
        } catch {
            client.emit(SESSION_EXPIRED);
            client.disconnect(true);
        }
    }

    handleDisconnect(client: Socket): void {
        const timer = this.expiryTimers.get(client.id);
        if (timer) clearTimeout(timer);
        this.expiryTimers.delete(client.id);
    }

    private expireAt(client: Socket, at: number): void {
        const timer = setTimeout(
            () => {
                this.logger.debug(`Access token expired for socket ${client.id}`);
                client.emit(SESSION_EXPIRED);
                client.disconnect(true);
            },
            Math.min(Math.max(at - Date.now(), 0), MAX_TIMEOUT_MS),
        );
        this.expiryTimers.set(client.id, timer);
    }
}

function tokenOf(client: Socket): string | undefined {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    if (typeof auth?.token === 'string') return auth.token.replace(/^Bearer /, '');
    const [type, token] = client.handshake.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
}
