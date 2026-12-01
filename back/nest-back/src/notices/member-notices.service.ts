import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';
import type { MemberNotice } from './member-notice';

const NOTICE = 'notice';

/** In-process bus between the services that change state and the realtime gateway. */
@Injectable()
export class MemberNotices {
    private readonly emitter = new EventEmitter();

    /** Call after the transaction commits, never inside it. */
    publish(notices: readonly MemberNotice[]): void {
        for (const notice of notices) this.emitter.emit(NOTICE, notice);
    }

    subscribe(listener: (notice: MemberNotice) => void): () => void {
        this.emitter.on(NOTICE, listener);
        return () => this.emitter.off(NOTICE, listener);
    }
}
