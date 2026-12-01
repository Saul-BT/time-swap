import { ListingOutputDto } from "./dto-outputs/listing.output.dto";
import { Listing } from "./entities/listing.entity";
import { effectiveListingStatus } from "./listing-availability";

export function mapListingOutput(listing: Listing): ListingOutputDto {
    const result: ListingOutputDto = {
        id: listing.id,
        title: listing.title,
        summary: listing.description,
        kind: listing.kind,
        mode: listing.mode,
        byline: `${listing.author.name} · ${listing.location ?? listing.category.name}`,
        hours: listing.duration,
        authorId: listing.author.id,
        authorName: listing.author.name ?? '',
        categoryId: listing.category.id,
        categoryName: listing.category.name,
        status: effectiveListingStatus(listing),
        createdAt: listing.createdAt,
        expiresAt: listing.expiresAt,
    };

    return result;
}