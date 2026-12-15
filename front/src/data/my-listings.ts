import type { ListingAction, ListingStatus, MyListingsErrorId } from "./types";

/**
 * What the author can do from each status. Mirrors the transitions the
 * backend allows; moderation and removal are final for the author.
 */
export const LISTING_ACTIONS: Record<ListingStatus, readonly ListingAction[]> =
  {
    draft: ["withdraw"],
    active: ["pause", "withdraw"],
    paused: ["resume", "withdraw"],
    expired: ["renew", "withdraw"],
    removed: [],
    moderationHold: [],
  };

const ERROR_IDS: readonly MyListingsErrorId[] = [
  "mustRenew",
  "invalidDate",
  "failed",
];

export function isListingAction(value: unknown): value is ListingAction {
  return (
    typeof value === "string" &&
    Object.values(LISTING_ACTIONS).some((actions) =>
      actions.some((action) => action === value),
    )
  );
}

export function isMyListingsErrorId(
  value: unknown,
): value is MyListingsErrorId {
  return ERROR_IDS.some((id) => id === value);
}
