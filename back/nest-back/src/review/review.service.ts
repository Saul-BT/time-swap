import { Injectable, Logger } from "@nestjs/common";
import { UserActiveInterface } from "src/common/interfaces/user-active.interface";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Review } from "./entities/review.entity";
import CreateReviewDto from "./dto/create-review.dto";
import UpdateReviewDto from "./dto/update-review.dto";
import { ReviewOutputDto } from "./dto-outputs/review.output.dto";
import { ErrorManager } from "src/common/error-handling/error.manager";
import { Role } from "src/common/enums/role.enum";
import { mapReviewOutput } from "./review.mapper";
import { Exchange } from "src/agreement/entities/exchange.entity";
import { ExchangeStatus } from "src/agreement/enums/exchange-status.enum";
import { displayName } from "src/user/member-identity";

const PENDING_REVIEWS = 10;

export type PendingReview = { exchangeId: number; counterpart: string; listing: string; since: Date };


@Injectable()
export class ReviewService {
    private readonly logger = new Logger(ReviewService.name);

    constructor (
        @InjectRepository(Review)
        private readonly reviewRepository: Repository<Review>,
        @InjectRepository(Exchange)
        private readonly exchangeRepository: Repository<Exchange>,
    ) {}

    async create(user: UserActiveInterface, createDto: CreateReviewDto) {
        const exchange = await this.exchangeRepository.findOne({
            where: { id: createDto.exchangeId },
            relations: { agreement: { provider: true, receiver: true } },
        });
        const agreement = exchange?.agreement;
        if (!exchange || !agreement || (agreement.provider.id !== user.id && agreement.receiver.id !== user.id)) {
            throw new ErrorManager('NOT_FOUND', 'Exchange not found');
        }

        // ADR 0005: only a completed exchange can be reviewed
        if (exchange.status !== ExchangeStatus.COMPLETED) {
            throw new ErrorManager('CONFLICT', 'Only a completed exchange can be reviewed');
        }

        const review = this.reviewRepository.create();
        review.exchange = exchange;
        review.author = user.id === agreement.provider.id ? agreement.provider : agreement.receiver;
        review.reviewedUser = user.id === agreement.provider.id ? agreement.receiver : agreement.provider;

        const existing = await this.reviewRepository.existsBy({ exchange: { id: exchange.id }, author: { id: user.id } });
        if (existing) {
            throw new ErrorManager('CONFLICT', 'Review already exists');
        }

        review.score = createDto.score;
        review.description = createDto.description;

        return mapReviewOutput(await this.reviewRepository.save(review));
    }

    /** Completed exchanges the member took part in and has not reviewed yet, newest first. */
    async pendingFor(memberId: number): Promise<PendingReview[]> {
        const exchanges = await this.exchangeRepository
            .createQueryBuilder('exchange')
            .innerJoinAndSelect('exchange.agreement', 'agreement')
            .innerJoinAndSelect('agreement.provider', 'provider')
            .innerJoinAndSelect('agreement.receiver', 'receiver')
            .innerJoinAndSelect('agreement.listing', 'listing')
            .where('exchange.status = :completed', { completed: ExchangeStatus.COMPLETED })
            .andWhere('(provider.id = :memberId OR receiver.id = :memberId)', { memberId })
            .andWhere(
                'NOT EXISTS (SELECT 1 FROM review r WHERE r."exchangeId" = exchange.id AND r."authorId" = :memberId)',
                { memberId },
            )
            .orderBy('exchange.completedAt', 'DESC')
            .take(PENDING_REVIEWS)
            .getMany();

        return exchanges.map((exchange) => {
            const { provider, receiver, listing } = exchange.agreement;
            return {
                exchangeId: exchange.id,
                counterpart: displayName(provider.id === memberId ? receiver : provider),
                listing: listing.title,
                since: exchange.completedAt ?? exchange.startedAt,
            };
        });
    }

    async update(user: UserActiveInterface, id: number, updateDto: UpdateReviewDto) {
        //all properties in dto are optional, need to check its not empty first
        if (!Object.values(updateDto).some(value => value !== undefined)) {
            throw new ErrorManager('BAD_REQUEST', 'Empty DTO');
        }

        const review = await this.reviewRepository.findOne({
            where: { id },
            relations: { author: true, reviewedUser: true, exchange: true }
        })

        if (!review) {
            throw new ErrorManager('NOT_FOUND', 'Review not found');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== review.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to modify review');
        }

        if (updateDto.score) review.score = updateDto.score;
        if (updateDto.description) review.description = updateDto.description;

        return mapReviewOutput(await this.reviewRepository.save(review));
    }

    async getById(id: number): Promise<ReviewOutputDto> {
        const review = await this.reviewRepository.findOne({
            where: { id },
            relations: { author: true, reviewedUser: true, exchange: true }
        })

        if (!review) {
            throw new ErrorManager('NOT_FOUND', 'Review not found');
        }

        return mapReviewOutput(review);
    }

    async remove(user:UserActiveInterface, id: number) {
        const review = await this.reviewRepository.findOne({
            where: { id },
            relations: { author: true }
        })

        if (!review) {
            throw new ErrorManager('NOT_FOUND', 'Review not found');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== review.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to delete review');
        }

        return this.reviewRepository.remove(review);
    }
}