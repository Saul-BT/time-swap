const DAY_MS = 86_400_000;

function positiveNumber(name: string, fallback: number): number {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** ADR 0018. */
export function contactRequestTtlMs(): number {
    return positiveNumber('CONTACT_REQUEST_TTL_DAYS', 14) * DAY_MS;
}

/** ADR 0019. */
export function listingTtlMs(): number {
    return positiveNumber('LISTING_TTL_DAYS', 60) * DAY_MS;
}

/** Zone used to turn instants into the calendar days and wall-clock times the member sees. */
export function memberTimeZone(): string {
    return process.env.MEMBER_TIME_ZONE || 'Europe/Madrid';
}

export { DAY_MS };
