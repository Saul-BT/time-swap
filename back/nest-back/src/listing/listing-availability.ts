import type { Listing } from './entities/listing.entity';
import { ListingStatus } from './enums/listing-status.enum';

const EXPIRING = [ListingStatus.ACTIVE, ListingStatus.PAUSED];

/**
 * `expiresAt` wins over the stored status: an active or paused listing past it
 * is expired even before the hourly job writes so (ADR 0019).
 */
export function effectiveListingStatus(listing: Pick<Listing, 'status' | 'expiresAt'>, now = new Date()): ListingStatus {
    if (EXPIRING.includes(listing.status) && listing.expiresAt && listing.expiresAt <= now) {
        return ListingStatus.EXPIRED;
    }
    return listing.status;
}

/** Only an active listing within its lifetime takes new contact requests. */
export function acceptsContact(listing: Pick<Listing, 'status' | 'expiresAt'>, now = new Date()): boolean {
    return effectiveListingStatus(listing, now) === ListingStatus.ACTIVE;
}
