import type { UserActiveInterface } from '../common/interfaces/user-active.interface';

export const REALTIME_AUDIENCE = 'realtime';

/** Long enough to open the socket; the socket then lives until `sessionExp`. */
export const TICKET_TTL_SECONDS = 60;

/**
 * What the browser gets instead of the access token, which stays in an
 * httpOnly cookie. It only opens the notices socket.
 */
export type RealtimeTicketPayload = Pick<UserActiveInterface, 'id' | 'validated'> & {
    aud: typeof REALTIME_AUDIENCE;
    /** Expiry of the access token it was issued from, in seconds. */
    sessionExp?: number;
};

/** A different key from access tokens, so a ticket is never accepted by the HTTP guard. */
export function realtimeTicketSecret(): string {
    return `${process.env.JWT_SECRET ?? ''}:realtime`;
}
