import { ConflictException, ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';

/**
 * ADR 0018: the sender never learns whether it was a rejection, a block or the
 * pair limit, nor when they could try again.
 */
export class ContactUnavailableException extends ForbiddenException {
    constructor() {
        super({ code: 'CONTACT_UNAVAILABLE', message: 'You cannot send more requests to this person' });
    }
}

/** A limit on the sender's own account: saying which one and when it frees reveals nothing about anyone else. */
export class ContactLimitException extends HttpException {
    constructor(code: 'DAILY_LIMIT' | 'PENDING_LIMIT', retryAt: Date) {
        super({ code, message: 'Contact request limit reached', retryAt: retryAt.toISOString() }, HttpStatus.TOO_MANY_REQUESTS);
    }
}

export class ContactRequestConflictException extends ConflictException {
    constructor(code: 'ALREADY_PENDING' | 'INCOMING_PENDING' | 'NOT_PENDING' | 'EXPIRED') {
        super({ code, message: `Contact request: ${code}` });
    }
}
