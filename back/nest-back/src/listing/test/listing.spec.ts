import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Role } from 'src/common/enums/role.enum';
import { CategoryService } from 'src/category/category.service';
import { UserService } from 'src/user/user.service';
import { Listing } from '../entities/listing.entity';
import { ListingStatus } from '../enums/listing-status.enum';
import { canTransition } from '../listing-transitions';
import { ListingService } from '../listing.service';

// Collaborators this test does not need: replaced by empty classes
jest.mock('src/user/user.service', () => ({ UserService: class UserService {} }));
jest.mock('src/category/category.service', () => ({ CategoryService: class CategoryService {} }));

const ana = { id: 1, role: Role.USER } as any; // author
const beto = { id: 2, role: Role.USER } as any; // someone else

const futureDate = () => new Date(Date.now() + 24 * 60 * 60 * 1000);
const pastDate = () => new Date(Date.now() - 24 * 60 * 60 * 1000);

const listingFixture = (over: Record<string, unknown> = {}) => ({
    id: 1,
    title: 'Guitar lessons',
    description: 'Lessons for beginners',
    kind: 'offer',
    mode: 'remote',
    duration: '1 h',
    location: null,
    status: ListingStatus.ACTIVE,
    expiresAt: null,
    createdAt: new Date(),
    author: { id: 1, name: 'Ana' },
    category: { id: 1, name: 'Music' },
    ...over,
});

describe('canTransition', () => {
    it('allows the domain transitions', () => {
        expect(canTransition(ListingStatus.ACTIVE, ListingStatus.PAUSED)).toBe(true);
        expect(canTransition(ListingStatus.PAUSED, ListingStatus.ACTIVE)).toBe(true);
        expect(canTransition(ListingStatus.ACTIVE, ListingStatus.EXPIRED)).toBe(true);
        expect(canTransition(ListingStatus.EXPIRED, ListingStatus.ACTIVE)).toBe(true);
        expect(canTransition(ListingStatus.DRAFT, ListingStatus.ACTIVE)).toBe(true);
    });

    it('allows removing from any state except removed and moderation hold', () => {
        expect(canTransition(ListingStatus.DRAFT, ListingStatus.REMOVED)).toBe(true);
        expect(canTransition(ListingStatus.ACTIVE, ListingStatus.REMOVED)).toBe(true);
        expect(canTransition(ListingStatus.PAUSED, ListingStatus.REMOVED)).toBe(true);
        expect(canTransition(ListingStatus.EXPIRED, ListingStatus.REMOVED)).toBe(true);
        expect(canTransition(ListingStatus.REMOVED, ListingStatus.REMOVED)).toBe(false);
        expect(canTransition(ListingStatus.MODERATION_HOLD, ListingStatus.REMOVED)).toBe(false);
    });

    it('rejects transitions that do not exist', () => {
        expect(canTransition(ListingStatus.REMOVED, ListingStatus.ACTIVE)).toBe(false);
        expect(canTransition(ListingStatus.ACTIVE, ListingStatus.DRAFT)).toBe(false);
        expect(canTransition(ListingStatus.EXPIRED, ListingStatus.PAUSED)).toBe(false);
    });
});

describe('ListingService', () => {
    let service: ListingService;
    let repo: Record<string, jest.Mock>;

    beforeEach(async () => {
        repo = {
            findOne: jest.fn(),
            findAndCount: jest.fn(),
            save: jest.fn(async (x: object) => x),
            update: jest.fn(),
            create: jest.fn(),
            remove: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ListingService,
                { provide: getRepositoryToken(Listing), useValue: repo },
                { provide: CategoryService, useValue: {} },
                { provide: UserService, useValue: {} },
            ],
        }).compile();

        service = module.get(ListingService);
    });

    describe('pause', () => {
        it('pauses an active listing of its author and expires overdue ones first', async () => {
            repo.findOne.mockResolvedValue(listingFixture());
            const result = await service.pause(ana, 1);
            expect(result.status).toBe(ListingStatus.PAUSED);
            expect(repo.update).toHaveBeenCalled();
        });

        it('throws FORBIDDEN when the user is not the author', async () => {
            repo.findOne.mockResolvedValue(listingFixture());
            await expect(service.pause(beto, 1)).rejects.toMatchObject({ type: 'FORBIDDEN' });
            expect(repo.save).not.toHaveBeenCalled();
        });

        it('throws NOT_FOUND when the listing does not exist', async () => {
            repo.findOne.mockResolvedValue(null);
            await expect(service.pause(ana, 99)).rejects.toMatchObject({ type: 'NOT_FOUND' });
        });

        it('throws CONFLICT when the listing is already expired', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.EXPIRED }));
            await expect(service.pause(ana, 1)).rejects.toMatchObject({ type: 'CONFLICT' });
        });
    });

    describe('resume', () => {
        it('resumes a paused listing', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.PAUSED }));
            const result = await service.resume(ana, 1);
            expect(result.status).toBe(ListingStatus.ACTIVE);
        });

        it('throws CONFLICT when the deadline has passed, it must be renewed', async () => {
            repo.findOne.mockResolvedValue(
                listingFixture({ status: ListingStatus.PAUSED, expiresAt: pastDate() }),
            );
            await expect(service.resume(ana, 1)).rejects.toMatchObject({ type: 'CONFLICT' });
        });
    });

    describe('renew', () => {
        it('throws CONFLICT when the listing is not expired', async () => {
            repo.findOne.mockResolvedValue(listingFixture());
            await expect(
                service.renew(ana, 1, { expiresAt: futureDate().toISOString() }),
            ).rejects.toMatchObject({ type: 'CONFLICT' });
        });

        it('throws BAD_REQUEST when the new date is in the past', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.EXPIRED }));
            await expect(
                service.renew(ana, 1, { expiresAt: pastDate().toISOString() }),
            ).rejects.toMatchObject({ type: 'BAD_REQUEST' });
        });

        it('renews an expired listing with a future date', async () => {
            repo.findOne.mockResolvedValue(
                listingFixture({ status: ListingStatus.EXPIRED, expiresAt: pastDate() }),
            );
            const result = await service.renew(ana, 1, { expiresAt: futureDate().toISOString() });
            expect(result.status).toBe(ListingStatus.ACTIVE);
            expect(result.expiresAt && result.expiresAt > new Date()).toBe(true);
        });
    });

    describe('withdraw', () => {
        it('withdraws an active listing and stores the date', async () => {
            const listing = listingFixture();
            repo.findOne.mockResolvedValue(listing);
            const result = await service.withdraw(ana, 1);
            expect(result.status).toBe(ListingStatus.REMOVED);
            expect((listing as any).cancelledTime).toBeInstanceOf(Date);
        });

        it('throws CONFLICT when the listing is already removed', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.REMOVED }));
            await expect(service.withdraw(ana, 1)).rejects.toMatchObject({ type: 'CONFLICT' });
        });

        it('throws FORBIDDEN when the user is not the author', async () => {
            repo.findOne.mockResolvedValue(listingFixture());
            await expect(service.withdraw(beto, 1)).rejects.toMatchObject({ type: 'FORBIDDEN' });
        });
    });

    describe('mine', () => {
        it('returns only my listings, filtered by status and paginated', async () => {
            repo.findAndCount.mockResolvedValue([[listingFixture({ status: ListingStatus.PAUSED })], 11]);

            const result = await service.mine(ana, { status: ListingStatus.PAUSED, page: 2, pageSize: 10 } as any);

            expect(repo.findAndCount).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { author: { id: 1 }, status: ListingStatus.PAUSED },
                    skip: 10,
                    take: 10,
                }),
            );
            expect(result.total).toBe(11);
            expect(result.totalPages).toBe(2);
            expect(result.list[0]?.authorId).toBe(1);
        });
    });

    describe('update', () => {
        it('does not allow editing a removed listing', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.REMOVED }));
            await expect(service.update(ana, 1, { title: 'New' } as any)).rejects.toMatchObject({
                type: 'FORBIDDEN',
            });
        });

        it('allows editing a paused listing', async () => {
            repo.findOne.mockResolvedValue(listingFixture({ status: ListingStatus.PAUSED }));
            const result = await service.update(ana, 1, { title: 'New title' } as any);
            expect(result.title).toBe('New title');
            expect(repo.save).toHaveBeenCalled();
        });

        it("does not allow editing someone else's listing", async () => {
            repo.findOne.mockResolvedValue(listingFixture());
            await expect(service.update(beto, 1, { title: 'New' } as any)).rejects.toMatchObject({
                type: 'FORBIDDEN',
            });
        });
    });
});