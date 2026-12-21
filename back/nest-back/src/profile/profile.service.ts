import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorManager } from 'src/common/error-handling/error.manager';
import type { UserActiveInterface } from 'src/common/interfaces/user-active.interface';
import { User } from 'src/user/entities/user.entity';
import { ProfileVisibility } from 'src/user/enums/profile-visibility.enum';
import { PublicProfileDto } from './dto/public-profile.dto';

/**
 * Optional fields the owner can hide (CA-3). Extend this list when issue #5
 * (Manage profile) defines the real set.
 */
const HIDEABLE_FIELDS = ['presentation', 'areaZone', 'modalities', 'interests'] as const;
type HideableField = (typeof HIDEABLE_FIELDS)[number];

@Injectable()
export class ProfileService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    /**
     * Returns the public profile of `profileUserId`, filtered by who is asking.
     * `viewer` is undefined when the request comes from a visitor without a
     * session (issue #22).
     */
    async getPublicProfile(profileUserId: number, viewer: UserActiveInterface | undefined): Promise<PublicProfileDto> {
        const user = await this.userRepository.findOne({
            where: { id: profileUserId },
            relations: { skills: true, interests: true },
        });

        // CA-11: no difference between missing, suspended or withdrawn
        if (!user) {
            throw new ErrorManager('NOT_FOUND', 'Profile not available');
        }

        const isOwnProfile = viewer?.id === user.id;

        // The owner decides whether visitors can see the profile (CA-4, CA-5)
        if (!viewer && !isOwnProfile && user.profileVisibility !== ProfileVisibility.PUBLIC) {
            throw new ErrorManager('UNAUTHORIZED', 'Sign in required to view this profile');
        }

        // TODO issue #32 / CON-08: a blocked member cannot see the profile of
        // whoever blocked them (CA-9). Not implemented: there is no block
        // entity between members yet.

        const hidden = new Set<string>(
            (user.hiddenFields ?? []).filter((field) => HIDEABLE_FIELDS.some((name) => name === field)),
        );
        const showField = (field: HideableField) => isOwnProfile || !hidden.has(field);

        return {
            id: user.id,
            name: user.name ?? '',
            presentation: showField('presentation') ? user.presentation : null,
            areaZone: showField('areaZone') ? user.areaZone : null,
            modalities: showField('modalities') ? (user.modalities ?? []) : [],
            skills: (user.skills ?? []).map((category) => category.name),
            interests: showField('interests') ? (user.interests ?? []).map((category) => category.name) : [],
            verified: user.verified,
            isOwnProfile,
            // TODO: fill with the member's active listings now that listings exist
            activeListings: [],
            // INT-05 (reputation) does not exist yet: empty state, never "bad reputation" (CA-6)
            reputation: { hasHistory: false },
        };
    }
}
