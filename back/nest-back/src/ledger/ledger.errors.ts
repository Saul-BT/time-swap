import { ConflictException } from '@nestjs/common';

/** The payer would go below their minimum balance. Says nothing about the other member. */
export class InsufficientMarginException extends ConflictException {
    constructor(readonly availableMinutes: number) {
        super({ code: 'INSUFFICIENT_MARGIN', message: 'Not enough margin for this exchange', availableMinutes });
    }
}
