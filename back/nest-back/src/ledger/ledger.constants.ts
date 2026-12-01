/** ADR 0002: the balance may go down to -3 hours. */
export const DEFAULT_MINIMUM_BALANCE_MINUTES = -180;

export const MINUTES_PER_HOUR = 60;

export function minutesToHours(minutes: number): number {
    return Math.round((minutes / MINUTES_PER_HOUR) * 100) / 100;
}
