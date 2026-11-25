import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bull';
import { DEFAULT_EXPIRY_CRON, EXPIRE_DUE_JOB, EXPIRY_QUEUE } from './expiry.queue';
import { ExpiryService } from './expiry.service';

/**
 * Bull keys a repeatable job by name and schedule, so every instance can
 * register it and each tick still runs on one worker only.
 */
@Processor(EXPIRY_QUEUE)
@Injectable()
export class ExpiryProcessor implements OnApplicationBootstrap {
    constructor(
        @InjectQueue(EXPIRY_QUEUE) private readonly queue: Queue,
        private readonly expiry: ExpiryService,
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        await this.queue.add(
            EXPIRE_DUE_JOB,
            {},
            {
                repeat: { cron: process.env.EXPIRY_CRON || DEFAULT_EXPIRY_CRON },
                removeOnComplete: true,
                removeOnFail: 20,
            },
        );
    }

    @Process(EXPIRE_DUE_JOB)
    async expireDue(): Promise<void> {
        await this.expiry.run();
    }
}
