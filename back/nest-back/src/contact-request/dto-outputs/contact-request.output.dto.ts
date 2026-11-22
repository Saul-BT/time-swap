import { ContactRequestStatus } from '../enums/contact-request-status.enum';

export class ContactRequestMemberDto {
    id!: number;
    name!: string;
}

export class ContactRequestOutputDto {
    id!: number;
    /** Effective status: a pending request past `expiresAt` reads as `expired`. */
    status!: ContactRequestStatus;
    listing!: { id: number; title: string };
    sender!: ContactRequestMemberDto;
    recipient!: ContactRequestMemberDto;
    message!: string | null;
    createdAt!: Date;
    expiresAt!: Date;
    resolvedAt!: Date | null;
}
