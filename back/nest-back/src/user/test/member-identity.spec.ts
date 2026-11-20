import { initialsOf, maskEmail, toMemberIdentity } from '../member-identity';

describe('member identity', () => {
    it('masks the local part and keeps the domain', () => {
        expect(maskEmail('nuria@correo.com')).toBe('n·····@correo.com');
        expect(maskEmail('x@a.es')).toBe('x·····@a.es');
    });

    it('never returns the address in clear', () => {
        const masked = maskEmail('secret.name@example.org');
        expect(masked).not.toContain('secret');
        expect(masked).not.toContain('name@');
    });

    it('takes initials from the first and last capitalised words', () => {
        expect(initialsOf('Nuria del Río')).toBe('NR');
        expect(initialsOf('Ana')).toBe('A');
        expect(initialsOf('ana lópez')).toBe('AL');
    });

    it('falls back to the nickname when the name is empty', () => {
        expect(
            toMemberIdentity({ name: '  ', nickname: 'nuri', mail: 'n@c.es', verified: true }),
        ).toEqual({ name: 'nuri', initials: 'N', maskedEmail: 'n·····@c.es', emailVerified: true });
    });
});
