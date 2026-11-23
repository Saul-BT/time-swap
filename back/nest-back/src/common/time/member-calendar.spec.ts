import { calendarDayOf, slotOf } from './member-calendar';

describe('member calendar', () => {
    it('reads the day in the member zone, not in UTC', () => {
        expect(calendarDayOf(new Date('2026-11-24T23:30:00Z'), 'Europe/Madrid')).toBe('2026-11-25');
        expect(calendarDayOf(new Date('2026-11-24T23:30:00Z'), 'UTC')).toBe('2026-11-24');
    });

    it('formats the wall-clock time on 24 hours', () => {
        expect(slotOf(new Date('2026-07-01T16:05:00Z'), 'Europe/Madrid')).toEqual({ day: '2026-07-01', time: '18:05' });
        expect(slotOf(new Date('2026-11-24T23:00:00Z'), 'Europe/Madrid')).toEqual({ day: '2026-11-25', time: '00:00' });
    });
});
