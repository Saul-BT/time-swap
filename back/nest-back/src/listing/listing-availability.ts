import type { Listing } from './entities/listing.entity';
import { ListingStatus } from './enums/listing-status.enum';

/** Paused, withdrawn or completed listings take no new contact requests. */
export function acceptsContact(listing: Pick<Listing, 'status'>): boolean {
    return listing.status === ListingStatus.ACTIVE;
}
