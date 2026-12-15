import { Injectable } from '@nestjs/common';

@Injectable()
export class ContactPermissionService {
    /**
     * ADR 0003: only an ACCEPTED contact request enables a conversation.
     *
     * TODO (issue #26): once contact request management exists, check here
     * whether an ACCEPTED request exists between both users for this listing
     * (and check blocks once they exist).
     *
     * Until then, it denies by default.
     */
    // eslint-disable-next-line @typescript-eslint/require-await
    async canStartConversation(
        _requesterId: number,
        _ownerId: number,
        _listingId: number,
    ): Promise<boolean> {
        return false;
    }
}