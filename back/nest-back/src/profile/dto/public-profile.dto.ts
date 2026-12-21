/**
 * Empty reputation state (CA-6): having no reviews is shown as having no
 * history, never as a bad reputation. It will be filled for real once
 * INT-05 exists.
 */
export class ReputationSummaryDto {
    hasHistory!: boolean;
    overallScore?: number;
    byService?: { service: string; score: number }[];
}

/** One of the member's active listings. */
export class ActiveListingSummaryDto {
    id!: number;
    title!: string;
}

export class PublicProfileDto {
    id!: number;
    name!: string;
    presentation!: string | null;
    areaZone!: string | null;
    modalities!: string[];
    skills!: string[];
    interests!: string[];
    verified!: boolean;
    isOwnProfile!: boolean;
    activeListings!: ActiveListingSummaryDto[];
    reputation!: ReputationSummaryDto;
}
