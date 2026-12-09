import { ApiProperty } from '@nestjs/swagger';
import { ListingKind } from '../enums/listing-kind.enum';
import { ListingMode } from '../enums/listing-mode.enum';
import { ListingStatus } from '../enums/listing-status.enum';

/**
 * Public listing response. It deliberately does NOT include the full `author`
 * entity (it would carry email and other private data): only its id and name.
 *  */
export class ListingOutputDto {
    @ApiProperty() id!: number;
    @ApiProperty() title!: string;
    @ApiProperty() summary!: string;
    @ApiProperty({ enum: ListingKind }) kind!: string;
    @ApiProperty({ enum: ListingMode }) mode!: string;
    @ApiProperty() byline!: string;
    @ApiProperty() hours!: string;
    @ApiProperty() categoryId!: number;
    @ApiProperty() categoryName!: string;
    @ApiProperty() authorId!: number;
    @ApiProperty() authorName!: string;
    @ApiProperty({ nullable: true, type: String }) area?: string;
    @ApiProperty({ enum: ListingStatus }) status!: ListingStatus;
    @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
    @ApiProperty() createdAt!: Date;
}