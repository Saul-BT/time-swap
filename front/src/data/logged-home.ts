import type { PendingKind } from "./types";

/** Most pressing first. Breaks ties when sorting by urgency, leads when sorting by kind. */
export const PENDING_PRIORITY: readonly PendingKind[] = [
  "dispute",
  "contactRequest",
  "proposal",
  "confirmExchange",
  "messages",
  "rating",
];

/** How many days ahead a deadline is announced above the selected day. */
export const DUE_SOON_DAYS = 3;
