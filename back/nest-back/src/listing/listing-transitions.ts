import { ListingStatus } from './enums/listing-status.enum';

export const ALLOWED_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
    [ListingStatus.DRAFT]: [ListingStatus.ACTIVE, ListingStatus.REMOVED],
    [ListingStatus.ACTIVE]: [ListingStatus.PAUSED, ListingStatus.EXPIRED, ListingStatus.REMOVED],
    [ListingStatus.PAUSED]: [ListingStatus.ACTIVE, ListingStatus.REMOVED],
    [ListingStatus.EXPIRED]: [ListingStatus.ACTIVE, ListingStatus.REMOVED],
    [ListingStatus.REMOVED]: [],
    // Managed by moderation, not by the author
    [ListingStatus.MODERATION_HOLD]: [],
};

export function canTransition(from: ListingStatus, to: ListingStatus): boolean {
    return ALLOWED_TRANSITIONS[from].includes(to);
}