import { ApiProperty, IntersectionType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, Min } from "class-validator";
import { ReviewDescriptionDto, ReviewScoreDto } from "./components-review.dto";

export class ReviewExchangeIdDto {
    @ApiProperty({ example: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    readonly exchangeId!: number;
}

export default class CreateReviewDto extends IntersectionType(
    ReviewExchangeIdDto,
    ReviewScoreDto,
    ReviewDescriptionDto,
) {}
