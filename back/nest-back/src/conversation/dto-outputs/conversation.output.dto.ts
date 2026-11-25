export class ParticipantOutputDto {
    id!: number;
    name!: string | null;
}

export class ConversationOutputDto {
    id!: number;
    listingId!: number;
    listingTitle!: string;
    requester!: ParticipantOutputDto;
    owner!: ParticipantOutputDto;
    createdAt!: Date;
    // Mensajes de la otra parte que aún no he leído
    unread?: number;
}
export class UnreadConversationDto {
    conversationId!: number;
    listingTitle!: string;
    counterpart!: string;
    unread!: number;
    /** Latest unread message, trimmed. */
    excerpt!: string;
    /** When the latest unread message arrived. */
    since!: Date;
}
