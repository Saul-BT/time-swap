import { Injectable } from '@nestjs/common';
import { ContactRequestService } from '../contact-request/contact-request.service';

@Injectable()
export class ContactPermissionService {
    constructor(private readonly contactRequests: ContactRequestService) {}

    /**
     * ADR 0003: only an accepted contact request opens the conversation.
     * TODO(CON-08): also deny when either member blocked the other, once blocks exist.
     */
    canStartConversation(requesterId: number, ownerId: number, listingId: number): Promise<boolean> {
        return this.contactRequests.hasAccepted(requesterId, ownerId, listingId);
    }
}
