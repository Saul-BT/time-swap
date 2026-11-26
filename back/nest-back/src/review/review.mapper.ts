import { ReviewOutputDto } from "./dto-outputs/review.output.dto";
import { Review } from "./entities/review.entity";

export function mapReviewOutput(review: Review): ReviewOutputDto {
    return {
        id: review.id,
        score: Number(review.score),
        authorId: review.author.id,
        reviewedId: review.reviewedUser.id,
        exchangeId: review.exchange.id,
        description: review.description,
        createdAt: review.createdAt,
    };
}
