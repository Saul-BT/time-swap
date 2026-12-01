import type { OwnListingsSummary } from '../own-listings-summary';
import { ListingOutputDto } from './listing.output.dto';

export class MyListingsOutputDto {
    listings!: ListingOutputDto[];
    summary!: OwnListingsSummary;
}
