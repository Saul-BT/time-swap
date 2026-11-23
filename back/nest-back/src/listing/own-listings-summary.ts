import { DAY_MS } from '../common/config/domain-config';
import { calendarDayOf, type CalendarDay } from '../common/time/member-calendar';
import type { Listing } from './entities/listing.entity';
import { ListingStatus } from './enums/listing-status.enum';
import { effectiveListingStatus } from './listing-availability';

/** "Mis anuncios" shows everything but withdrawn and completed listings. */
export const OWN_LISTING_STATUSES = [ListingStatus.ACTIVE, ListingStatus.PAUSED, ListingStatus.EXPIRED];

/** How far ahead an active listing counts as expiring. */
export const EXPIRING_SOON_MS = 7 * DAY_MS;

/** Same shape as the front's `OwnListingsSummary`. */
export type OwnListingsSummary = {
    active: number;
    expiring: { title: string; on: CalendarDay }[];
    paused: { title: string }[];
};

export function summariseOwnListings(
    listings: readonly Pick<Listing, 'title' | 'status' | 'expiresAt'>[],
    now: Date,
): OwnListingsSummary {
    const active = listings.filter((l) => effectiveListingStatus(l, now) === ListingStatus.ACTIVE);
    return {
        active: active.length,
        expiring: active
            .filter((l) => l.expiresAt && l.expiresAt.getTime() - now.getTime() <= EXPIRING_SOON_MS)
            .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime())
            .map((l) => ({ title: l.title, on: calendarDayOf(l.expiresAt!) })),
        paused: listings
            .filter((l) => effectiveListingStatus(l, now) === ListingStatus.PAUSED)
            .map((l) => ({ title: l.title })),
    };
}
