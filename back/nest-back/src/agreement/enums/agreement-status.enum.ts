export enum AgreementStatus {
    DRAFT = 'draft',
    PROPOSED = 'proposed',
    ACCEPTED = 'accepted',
    ACTIVE = 'active',
    CANCELLED = 'cancelled',
    // Todas las prestaciones confirmadas: libera la conversación para otro acuerdo
    COMPLETED = 'completed',
}