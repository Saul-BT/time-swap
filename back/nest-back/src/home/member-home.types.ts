import type { CalendarDay, Slot } from '../common/time/member-calendar';
import type { OwnListingsSummary } from '../listing/own-listings-summary';
import type { MemberIdentityDto } from '../user/member-identity';

/**
 * The member home contract. Mirrors `MemberHome` in `front/src/data/types.ts`;
 * change both together.
 */
export type ListingModeKey = 'inPerson' | 'remote' | 'both';

export type ProposalChange = 'time' | 'day' | 'hours';

type PendingBase = {
    id: string;
    counterpart: string;
    listing: string;
    /** ISO date-time of the event that put the item on the list. */
    since: string;
    due?: CalendarDay;
};

export type PendingItem =
    | (PendingBase & { kind: 'dispute' })
    | (PendingBase & { kind: 'contactRequest' })
    | (PendingBase & {
          kind: 'proposal';
          version: number;
          /** Absent when the proposal has no date yet. */
          slot?: Slot;
          mode: ListingModeKey;
          hours: number;
          change?: ProposalChange;
      })
    | (PendingBase & { kind: 'confirmExchange'; hours: number; direction: 'gave' | 'received' })
    | (PendingBase & { kind: 'messages'; unread: number; excerpt: string })
    | (PendingBase & { kind: 'rating' });

export type WaitingItem =
    | { id: string; kind: 'sentRequest'; counterpart: string; since: string; expiresOn: CalendarDay }
    | { id: string; kind: 'proposalReview'; counterpart: string; listing: string; version: number };

export type Appointment = {
    id: string;
    slot: Slot;
    title: string;
    shortTitle: string;
    counterpart: string;
    mode: ListingModeKey;
    hours: number;
    direction: 'give' | 'receive';
    status: 'confirmed' | 'awaitingYou';
};

export type FirstStepId = 'area' | 'publish' | 'discover';

export type MemberHome = {
    member: MemberIdentityDto;
    balanceHours: number;
    unreadMessages: number;
    pending: PendingItem[];
    waiting: WaitingItem[];
    appointments: Appointment[];
    ownListings: OwnListingsSummary;
    firstSteps?: { done: FirstStepId[] };
    sync: { status: 'upToDate'; lastSyncedAt: string };
};
