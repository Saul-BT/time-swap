import { Inject, Injectable, Logger } from "@nestjs/common";
import { UserActiveInterface } from "src/common/interfaces/user-active.interface";
import { CreateListingDTO } from "../listing/dto/create-listing.dto";
import { SearchListingDTO } from "../listing/dto/search-listing.dto";
import { InjectRepository } from "@nestjs/typeorm";
import { Listing } from "../listing/entities/listing.entity";
import { In, Repository } from "typeorm";
import { ErrorManager } from "src/common/error-handling/error.manager";
import { Role } from "src/common/enums/role.enum";
import { UserService } from "src/user/user.service";
import { UpdateListingDTO } from "../listing/dto/update-listing.dto";
import { CategoryService } from "src/category/category.service";
import { ListingOutputDto } from "./dto-outputs/listing.output.dto";
import { ListingStatus } from "./enums/listing-status.enum";
import { PaginatedResponse } from "src/common/dtos/paginated-output.dto";
import { listingTtlMs } from "src/common/config/domain-config";
import { MemberNotices } from "src/notices/member-notices.service";
import { MyListingsOutputDto } from "./dto-outputs/my-listings.output.dto";
import { effectiveListingStatus } from "./listing-availability";
import { OWN_LISTING_STATUSES, summariseOwnListings } from "./own-listings-summary";


@Injectable()
export class ListingService {
    private readonly logger = new Logger(ListingService.name);

    constructor (
        @InjectRepository(Listing)
        private readonly listingRepository: Repository<Listing>,
        @Inject(CategoryService)
        private readonly categoryService: CategoryService,
        @Inject(UserService)
        private readonly userService: UserService,
        private readonly notices: MemberNotices,
    ) {}

    mapListingOutput (listing: Listing): ListingOutputDto {
        return {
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
        }
    }

    async create(user: UserActiveInterface, createDto: CreateListingDTO) {
        const listing = this.listingRepository.create();

        const userEntity = await this.userService.findAllData(user.mail);
        if (!userEntity) {
            throw new ErrorManager('NOT_FOUND', 'User not found');
        }
        listing.author = userEntity;

        const category = await this.categoryService.getCategory(createDto.categoryId);
        listing.category = category; //cascade save

        //string to datetime needs separate logic
        /*listing.startDateTime = new Date(createDto.startTime);

        const minimumStartTime = new Date;
        if (listing.startDateTime < minimumStartTime) {
            throw new ErrorManager('CONFLICT', 'startTime cannot be in the past');
        }*/

        //the rest can be copied as is
        Object.assign(listing, {
            ...createDto,
            startTime: undefined,
            categoryId: undefined
        });

        listing.status = ListingStatus.ACTIVE;
        listing.expiresAt = new Date(Date.now() + listingTtlMs());

        //todo if location is absent from any type other than remote, reject

        return this.mapListingOutput(await this.listingRepository.save(listing));
    }
        
    async update(user: UserActiveInterface, id: number, updateDto: UpdateListingDTO) {
        //all properties in dto are optional, need to check its not empty first
        if (!Object.values(updateDto).some(value => value !== undefined)) {
            throw new ErrorManager('BAD_REQUEST', 'Empty DTO');
        }

        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { category: true, author: true } //todo get revisions as well
        })

        if (!listing) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }

        if (listing.status !== ListingStatus.ACTIVE) {
            throw new ErrorManager('FORBIDDEN', 'Listing is not active');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== listing.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to delete listing');
        }

        //entity relation needs separate logic
        if (updateDto.categoryId && listing.category.id !== updateDto.categoryId) {
            const category = await this.categoryService.getCategory(updateDto.categoryId);
            listing.category = category; //cascade save
        }

        //string to datetime needs separate logic
        /*if (updateDto.startTime) {
            listing.startDateTime = new Date(updateDto.startTime);

            const minimumStartTime = new Date;
            if (listing.startDateTime < minimumStartTime) {
                throw new ErrorManager('CONFLICT', 'startTime cannot be in the past');
            }
        }*/

        //the rest can be copied as is
        Object.assign(listing, {
            ...updateDto,
            startTime: undefined,
            categoryId: undefined
        });

        return this.mapListingOutput(await this.listingRepository.save(listing));
    }

    async getById(id: number): Promise<ListingOutputDto> {
        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { category:true, author: true } //todo get revisions as well
        })

        if (!listing) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }

        return this.mapListingOutput(listing);
    }

    async search(searchDto: SearchListingDTO): Promise<PaginatedResponse<ListingOutputDto>> {
        const query = this.listingRepository.createQueryBuilder('listing');

        if (searchDto.title) {
            query.andWhere(
                'listing.title ILIKE :title',
                { title: `%${searchDto.title}%` },
            );
        }

        if (searchDto.description) {
            query.andWhere(
                'listing.description ILIKE :description',
                { description: `%${searchDto.description}%` },
            );
        }

        if (searchDto.kind) {
            query.andWhere(
                'listing.kind = :kind',
                { type: searchDto.kind },
            );
        }

        if (searchDto.mode) {
            query.andWhere(
                'listing.mode = :mode',
                { mode: searchDto.mode },
            );
        }

        // Discovery only shows what still takes contact requests (ADR 0019)
        query.andWhere('listing.status = :active', { active: ListingStatus.ACTIVE });
        query.andWhere('(listing.expiresAt IS NULL OR listing.expiresAt > :now)', { now: new Date() });

        if (searchDto.duration) {
            query.andWhere(
                'listing.description ILIKE :duration',
                { description: `%${searchDto.duration}%` },
            );
        }

        if (searchDto.lowerStartTime) {
            query.andWhere(
                'listing.startTime >= :lowerStartTime',
                { lowerStartTime: searchDto.lowerStartTime },
            );
        }

        if (searchDto.higherStartTime) {
            query.andWhere(
                'listing.startTime <= :higherStartTime',
                { higherStartTime: searchDto.higherStartTime },
            );
        }

        if (searchDto.categoryIds?.length) {
            query.leftJoinAndSelect('listing.category', 'category')
                .andWhere(
                    'category.id IN (:...categoryIds)',
                    { categoryIds: searchDto.categoryIds },
                );
        }

        else {
            query.leftJoinAndSelect('listing.category', 'category');
        }

        query.leftJoinAndSelect('listing.author', 'user');

        if (!searchDto.page)
            searchDto.page = 1;
        if (!searchDto.pageSize)
            searchDto.pageSize = 20;

        query.skip((searchDto.page - 1) * searchDto.pageSize);
        query.take(searchDto.pageSize);

        const result = await query.getManyAndCount();

        return {
            list: result[0].map(listing => { return this.mapListingOutput(listing)}),
            page: searchDto.page,
            pageSize: searchDto.pageSize,
            total: result[1],
            totalPages: Math.ceil(result[1] / searchDto.pageSize),
        };
    }

    async complete(user:UserActiveInterface, id: number) {
        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { author: true }
        })

        if (!listing) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== listing.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to modify listing');
        }

        if (listing.status !== ListingStatus.ACTIVE) {
            throw new ErrorManager('FORBIDDEN', 'Listing is not active');
        }

        listing.status = ListingStatus.COMPLETED;
        listing.completedTime = new Date();

        return this.listingRepository.save(listing);
    }

    async cancel(user:UserActiveInterface, id: number) {
        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { author: true }
        })

        if (!listing) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== listing.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to modify listing');
        }

        // Withdrawing works from any open state and leaves formalised agreements alone
        if (![ListingStatus.ACTIVE, ListingStatus.PAUSED, ListingStatus.EXPIRED].includes(listing.status)) {
            throw new ErrorManager('FORBIDDEN', 'Listing cannot be withdrawn');
        }

        listing.status = ListingStatus.WITHDRAWN;
        listing.cancelledTime = new Date();

        return this.listingRepository.save(listing);
    }

    async mine(user: UserActiveInterface, now = new Date()): Promise<MyListingsOutputDto> {
        const listings = await this.listingRepository.find({
            where: { author: { id: user.id }, status: In(OWN_LISTING_STATUSES) },
            relations: { category: true, author: true },
            order: { createdAt: 'DESC' },
        });
        return {
            listings: listings.map((listing) => this.mapListingOutput(listing)),
            summary: summariseOwnListings(listings, now),
        };
    }

    pause(user: UserActiveInterface, id: number, now = new Date()): Promise<ListingOutputDto> {
        return this.transition(user, id, now, (status) => {
            if (status !== ListingStatus.ACTIVE) throw new ErrorManager('CONFLICT', 'Only an active listing can be paused');
            return {};
        }, ListingStatus.PAUSED);
    }

    resume(user: UserActiveInterface, id: number, now = new Date()): Promise<ListingOutputDto> {
        return this.transition(user, id, now, (status) => {
            if (status === ListingStatus.EXPIRED) throw new ErrorManager('CONFLICT', 'Listing expired: renew it instead');
            if (status !== ListingStatus.PAUSED) throw new ErrorManager('CONFLICT', 'Only a paused listing can be resumed');
            return {};
        }, ListingStatus.ACTIVE);
    }

    renew(user: UserActiveInterface, id: number, now = new Date()): Promise<ListingOutputDto> {
        return this.transition(user, id, now, (status) => {
            if (status !== ListingStatus.ACTIVE && status !== ListingStatus.EXPIRED) {
                throw new ErrorManager('CONFLICT', 'Only an active or expired listing can be renewed');
            }
            return { expiresAt: new Date(now.getTime() + listingTtlMs()) };
        }, ListingStatus.ACTIVE);
    }

    /**
     * Writes `expired` on active and paused listings past `expiresAt` and tells
     * each author. Idempotent: a second run finds nothing to update.
     */
    async expireDue(now = new Date()): Promise<number> {
        const result = await this.listingRepository
            .createQueryBuilder()
            .update(Listing)
            .set({ status: ListingStatus.EXPIRED })
            .where('status IN (:...open)', { open: [ListingStatus.ACTIVE, ListingStatus.PAUSED] })
            .andWhere('"expiresAt" <= :now', { now })
            .returning(['id', 'authorId', 'title'])
            .execute();
        const rows = (result.raw as { id: number; authorId: number; title: string }[]) ?? [];
        this.notices.publish(
            rows.map((row) => ({ memberId: row.authorId, type: 'listing.expired', resourceId: row.id, listing: row.title })),
        );
        return rows.length;
    }

    private async transition(
        user: UserActiveInterface,
        id: number,
        now: Date,
        check: (status: ListingStatus) => Partial<Listing>,
        next: ListingStatus,
    ): Promise<ListingOutputDto> {
        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { category: true, author: true },
        });
        if (!listing || listing.author.id !== user.id) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }
        const changes = check(effectiveListingStatus(listing, now));
        Object.assign(listing, changes, { status: next });
        return this.mapListingOutput(await this.listingRepository.save(listing));
    }

    async remove(user:UserActiveInterface, id: number) {
        const listing = await this.listingRepository.findOne({
            where: { id },
            relations: { author: true }
        })

        if (!listing) {
            throw new ErrorManager('NOT_FOUND', 'Listing not found');
        }

        if (user.role !== Role.SUPER_ADMIN && user.id !== listing.author.id) {
            throw new ErrorManager('FORBIDDEN', 'Not allowed to delete listing');
        }

        //only allow superadmin to delete logs
        if (user.role !== Role.SUPER_ADMIN && listing.status === ListingStatus.COMPLETED) {
            throw new ErrorManager('FORBIDDEN', 'Completed listings cannot be deleted');
        }

        return this.listingRepository.remove(listing);
    }
}