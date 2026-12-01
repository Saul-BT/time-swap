export enum DisputeStatus {
    OPEN = 'open',
    AWAITING_INFORMATION = 'awaitingInformation',
    UNDER_REVIEW = 'underReview',
    RESOLVED = 'resolved',
    CLOSED = 'closed',
}

/** Still blocks the settlement and still shows on the home. */
export const UNRESOLVED_DISPUTE = [DisputeStatus.OPEN, DisputeStatus.AWAITING_INFORMATION, DisputeStatus.UNDER_REVIEW];
