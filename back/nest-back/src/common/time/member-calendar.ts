import { memberTimeZone } from '../config/domain-config';

/** `YYYY-MM-DD`, the same shape as the front's `CalendarDay`. */
export type CalendarDay = `${number}-${number}-${number}`;

/** A calendar day plus a wall-clock time such as `"18:00"`, as the member sees them. */
export type Slot = { day: CalendarDay; time: string };

/**
 * @example calendarDayOf(new Date('2026-11-24T23:30:00Z'), 'Europe/Madrid') // '2026-11-25'
 */
export function calendarDayOf(date: Date, timeZone = memberTimeZone()): CalendarDay {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        date,
    ) as CalendarDay;
}

/**
 * @example slotOf(new Date('2026-11-24T17:00:00Z'), 'Europe/Madrid') // { day: '2026-11-24', time: '18:00' }
 */
export function slotOf(date: Date, timeZone = memberTimeZone()): Slot {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
        date,
    );
    return { day: calendarDayOf(date, timeZone), time };
}
