import { cacheLife } from "next/cache";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/session/tokens";
import type { LiveUpdateKind, MemberHome } from "./types";

/** Written by the live channel; read here so the page renders what it pushed. */
export const HOME_SYNC_COOKIE = "homeSync";

/** How long a live or offline mark outlives the event that set it. */
export const HOME_SYNC_MAX_AGE_SECONDS = 120;

export type HomeSyncMark =
  | {
      status: "live";
      /** Items that arrived after this instant are marked as new. */
      since: string;
      /** Type of the ADR 0017 notice, such as `contactRequest.received`. */
      type: string;
      counterpart?: string;
      listing?: string;
    }
  | { status: "offline"; lastSyncedAt: string };

export type MemberHomeResult =
  | { kind: "home"; home: MemberHome }
  | { kind: "signedOut" }
  | { kind: "sessionExpired" };

function readMark(raw: string | undefined): HomeSyncMark | undefined {
  if (!raw) return undefined;
  try {
    const mark = JSON.parse(raw) as HomeSyncMark;
    return mark.status === "live" || mark.status === "offline"
      ? mark
      : undefined;
  } catch {
    return undefined;
  }
}

const LIVE_KIND: Record<string, LiveUpdateKind> = {
  "contactRequest.received": "contactRequest",
  "contactRequest.accepted": "contactAccepted",
  "message.created": "message",
  "proposal.created": "proposal",
  "proposal.responded": "proposalResponded",
  "exchange.marked": "exchange",
  "exchange.confirmed": "exchange",
  "exchange.rejected": "exchange",
};

/**
 * Lays what the live channel pushed over what the API returned. The API stays
 * the source of truth (ADR 0017): this only changes the status line, the
 * banner and which rows read as new.
 */
export function withSyncMark(
  home: MemberHome,
  mark: HomeSyncMark | undefined,
): MemberHome {
  if (!mark) return home;
  if (mark.status === "offline") {
    return {
      ...home,
      sync: { status: "offline", lastSyncedAt: mark.lastSyncedAt },
    };
  }
  return {
    ...home,
    pending: home.pending.map((item) =>
      item.since > mark.since ? { ...item, isNew: true } : item,
    ),
    sync: { ...home.sync, status: "live" },
    liveUpdate: mark.listing
      ? {
          kind: LIVE_KIND[mark.type] ?? "other",
          counterpart: mark.counterpart ?? "",
          listing: mark.listing,
        }
      : undefined,
  };
}

/**
 * The signed-in member's home. Private scope: the session cookie is read
 * inside, so neither the token nor the data ever reach a server cache.
 */
export async function getMemberHome(): Promise<MemberHomeResult> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE.access)?.value;
  if (!token) return { kind: "signedOut" };

  const response = await fetch(`${process.env.BACKEND_URL}/me/home`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (response.status === 401) return { kind: "sessionExpired" };
  if (!response.ok) {
    throw new Error(`Member home failed: ${response.status}`);
  }

  const home = (await response.json()) as MemberHome;
  return {
    kind: "home",
    home: withSyncMark(
      home,
      readMark(cookieStore.get(HOME_SYNC_COOKIE)?.value),
    ),
  };
}
