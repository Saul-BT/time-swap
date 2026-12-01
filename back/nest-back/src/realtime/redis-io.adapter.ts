import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

/** Shares socket rooms across instances through the Redis already used by Bull (ADR 0017). */
export class RedisIoAdapter extends IoAdapter {
    private adapterConstructor?: ReturnType<typeof createAdapter>;
    private clients: Redis[] = [];

    constructor(app: INestApplicationContext) {
        super(app);
    }

    async connectToRedis(host = process.env.REDIS_HOST ?? 'localhost', port = Number(process.env.REDIS_PORT ?? 6379)) {
        const pubClient = new Redis({ host, port, lazyConnect: true });
        const subClient = pubClient.duplicate();
        await Promise.all([pubClient.connect(), subClient.connect()]);
        this.clients = [pubClient, subClient];
        this.adapterConstructor = createAdapter(pubClient, subClient);
    }

    createIOServer(port: number, options?: ServerOptions): Server {
        const server = super.createIOServer(port, options) as Server;
        if (this.adapterConstructor) server.adapter(this.adapterConstructor);
        return server;
    }

    async close(server: Server): Promise<void> {
        await super.close(server);
        await Promise.all(this.clients.map((client) => client.quit()));
    }
}
