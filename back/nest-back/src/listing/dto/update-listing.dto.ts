import { OmitType, PartialType } from "@nestjs/swagger";
import { CreateListingDTO } from "./create-listing.dto";

// "kind" is omitted: the type cannot change after publishing
export class UpdateListingDTO extends OmitType(PartialType(CreateListingDTO), ['kind'] as const) {}