/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Role } from 'src/common/enums/role.enum';
import { User } from 'src/user/entities/user.entity';
import { ProfileVisibility } from 'src/user/enums/profile-visibility.enum';
import { ProfileService } from '../profile.service';

const ana = { id: 1, role: Role.USER } as any; // profile owner
const beto = { id: 2, role: Role.USER } as any; // another member

const userFixture = (over: Record<string, unknown> = {}) => ({
    id: 1,
    name: 'Ana',
    presentation: 'I teach guitar',
    areaZone: 'Lavapiés',
    modalities: ['inPerson'],
    skills: [{ id: 1, name: 'Music' }],
    interests: [{ id: 2, name: 'Cooking' }],
    verified: true,
    profileVisibility: ProfileVisibility.MEMBERS,
    hiddenFields: null,
    ...over,
});

describe('ProfileService', () => {
    let service: ProfileService;
    let repo: Record<string, jest.Mock>;

    beforeEach(async () => {
        repo = { findOne: jest.fn() };

        const module: TestingModule = await Test.createTestingModule({
            providers: [ProfileService, { provide: getRepositoryToken(User), useValue: repo }],
        }).compile();

        service = module.get(ProfileService);
    });

    it('throws 404 when the member does not exist', async () => {
        repo.findOne.mockResolvedValue(null);

        await expect(service.getPublicProfile(99, beto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws 401 when a visitor asks for a members only profile', async () => {
        repo.findOne.mockResolvedValue(userFixture());

        await expect(service.getPublicProfile(1, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('lets a visitor see a public profile', async () => {
        repo.findOne.mockResolvedValue(userFixture({ profileVisibility: ProfileVisibility.PUBLIC }));

        const profile = await service.getPublicProfile(1, undefined);

        expect(profile.name).toBe('Ana');
        expect(profile.isOwnProfile).toBe(false);
    });

    it('returns skills and interests as category names', async () => {
        repo.findOne.mockResolvedValue(userFixture());

        const profile = await service.getPublicProfile(1, beto);

        expect(repo.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ relations: { skills: true, interests: true } }),
        );
        expect(profile.skills).toEqual(['Music']);
        expect(profile.interests).toEqual(['Cooking']);
    });

    it('hides the fields the owner chose to hide from other members', async () => {
        repo.findOne.mockResolvedValue(userFixture({ hiddenFields: ['presentation', 'interests'] }));

        const profile = await service.getPublicProfile(1, beto);

        expect(profile.presentation).toBeNull();
        expect(profile.interests).toEqual([]);
        expect(profile.areaZone).toBe('Lavapiés');
    });

    it('shows hidden fields to the owner', async () => {
        repo.findOne.mockResolvedValue(userFixture({ hiddenFields: ['presentation', 'interests'] }));

        const profile = await service.getPublicProfile(1, ana);

        expect(profile.isOwnProfile).toBe(true);
        expect(profile.presentation).toBe('I teach guitar');
        expect(profile.interests).toEqual(['Cooking']);
    });

    it('returns an empty reputation, never a bad one', async () => {
        repo.findOne.mockResolvedValue(userFixture());

        const profile = await service.getPublicProfile(1, beto);

        expect(profile.reputation).toEqual({ hasHistory: false });
    });
});
