"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import {
  HOME_SYNC_COOKIE,
  HOME_SYNC_MAX_AGE_SECONDS,
  type HomeSyncMark,
} from "@/data/member-home";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session/tokens";

/**
 * A one-minute ticket for the notices socket. The access token stays in its
 * httpOnly cookie; the browser only ever holds this.
 */
export async function getRealtimeTicket(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE.access)?.value;
  if (!token || !process.env.BACKEND_URL) return null;

  const response = await fetch(
    `${process.env.BACKEND_URL}/me/realtime-ticket`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    },
  );
  if (!response.ok) return null;
  const { ticket } = (await response.json()) as { ticket?: string };
  return ticket ?? null;
}

async function setMark(mark: HomeSyncMark | null) {
  const cookieStore = await cookies();
  if (mark) {
    cookieStore.set(HOME_SYNC_COOKIE, JSON.stringify(mark), {
      ...sessionCookieOptions,
      maxAge: HOME_SYNC_MAX_AGE_SECONDS,
    });
  } else {
    cookieStore.delete(HOME_SYNC_COOKIE);
  }
  refresh();
}

/** Something changed for this member: reread the home and say so. */
export async function showLiveChange(
  since: string,
  type: string,
  counterpart?: string,
  listing?: string,
): Promise<void> {
  await setMark({ status: "live", since, type, counterpart, listing });
}

/** The live channel dropped: keep the data and say how old it is. */
export async function showOffline(lastSyncedAt: string): Promise<void> {
  await setMark({ status: "offline", lastSyncedAt });
}

/** Back in sync: reread from scratch (ADR 0017, reconnect means reread). */
export async function resync(): Promise<void> {
  await setMark(null);
}
