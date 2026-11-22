/** Notices of ADR 0017. The socket only says "this changed"; the client rereads by HTTP. */
export type MemberNoticeType =
    | 'contactRequest.received'
    | 'contactRequest.accepted'
    | 'contactRequest.rejected'
    | 'contactRequest.withdrawn'
    | 'contactRequest.expired'
    | 'message.created'
    | 'proposal.created'
    | 'proposal.responded'
    | 'exchange.marked'
    | 'exchange.confirmed'
    | 'exchange.rejected'
    | 'dispute.opened'
    | 'listing.expired';

/**
 * One notice for one member. Whoever publishes it decides who may see it, so a
 * notice only goes to members who can already read the resource by HTTP (ADR 0003).
 */
export type MemberNotice = {
    memberId: number;
    type: MemberNoticeType;
    resourceId: number;
    /** Display name of the other member, when there is one. */
    counterpart?: string;
    /** Title of the listing the notice is about. */
    listing?: string;
};
