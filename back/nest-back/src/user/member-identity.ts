import type { User } from './entities/user.entity';

export class MemberIdentityDto {
    name!: string;
    initials!: string;
    /** Never the address in clear: first letter of the local part and the domain. */
    maskedEmail!: string;
    emailVerified!: boolean;
}

/**
 * @example maskEmail('nuria@correo.com') // 'n·····@correo.com'
 */
export function maskEmail(mail: string): string {
    const at = mail.lastIndexOf('@');
    if (at <= 0) return '·····';
    return `${mail[0]}·····${mail.slice(at)}`;
}

/**
 * @example initialsOf('Nuria del Río') // 'NR'
 * @example initialsOf('ana') // 'A'
 */
export function initialsOf(name: string): string {
    const words = name
        .split(/\s+/)
        .filter((word) => word.length > 0 && word[0] === word[0].toLocaleUpperCase());
    const picked = words.length > 0 ? words : name.split(/\s+/).filter(Boolean);
    const first = picked[0]?.[0] ?? '';
    const last = picked.length > 1 ? (picked[picked.length - 1][0] ?? '') : '';
    return `${first}${last}`.toLocaleUpperCase();
}

export function toMemberIdentity(user: Pick<User, 'name' | 'nickname' | 'mail' | 'verified'>): MemberIdentityDto {
    const name = displayName(user);
    return {
        name,
        initials: initialsOf(name),
        maskedEmail: maskEmail(user.mail),
        emailVerified: user.verified,
    };
}

export function displayName(user: Pick<User, 'name' | 'nickname'>): string {
    return user.name?.trim() || user.nickname;
}
