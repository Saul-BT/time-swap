export enum ListingStatus {
    ACTIVE = 'active',
    PAUSED = 'paused',
    /** Past `expiresAt` (ADR 0019). Renewing brings it back to `active`. */
    EXPIRED = 'expired',
    /** The domain's `REMOVED`. */
    WITHDRAWN = 'withdrawn',
    COMPLETED = 'completed'
}
