"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import {
  getRealtimeTicket,
  resync,
  showLiveChange,
  showOffline,
} from "@/app/(site)/[lang]/home/actions";

/** Mobile networks drop sockets for a moment; only a longer gap reads as offline. */
const OFFLINE_AFTER_MS = 5_000;

const SESSION_EXPIRED = "session.expired";

type Notice = { type: string; counterpart?: string; listing?: string };

export type MemberHomeLiveProps = {
  /** The notices namespace of the API, such as `http://localhost:8000/notices`. */
  url: string;
  /** When the data on screen was read. Rows newer than this arrive as new. */
  lastSyncedAt: string;
};

/**
 * Keeps the member home current (ADR 0017). The socket only says that
 * something changed; the page then rereads everything by HTTP.
 */
export default function MemberHomeLive({
  url,
  lastSyncedAt,
}: MemberHomeLiveProps) {
  const router = useRouter();
  const lastSynced = useRef(lastSyncedAt);

  useEffect(() => {
    lastSynced.current = lastSyncedAt;
  }, [lastSyncedAt]);

  useEffect(() => {
    let offlineTimer: ReturnType<typeof setTimeout> | undefined;
    let offline = false;
    let renewing = false;

    const socket = io(url, {
      transports: ["websocket"],
      auth: (send) => {
        void getRealtimeTicket().then((token) => send({ token: token ?? "" }));
      },
    });

    socket.on("connect", () => {
      clearTimeout(offlineTimer);
      renewing = false;
      if (offline) {
        offline = false;
        void resync();
      }
    });

    socket.on("disconnect", (reason) => {
      if (reason === "io client disconnect" || renewing) return;
      offlineTimer = setTimeout(() => {
        offline = true;
        void showOffline(lastSynced.current);
      }, OFFLINE_AFTER_MS);
      if (reason === "io server disconnect") socket.connect();
    });

    // The access token ran out: the proxy renews it on the next request, then
    // a fresh ticket reopens the socket. If it cannot, the page signs out.
    socket.on(SESSION_EXPIRED, () => {
      renewing = true;
      router.refresh();
      setTimeout(() => socket.connect(), 1_000);
    });

    socket.onAny((type: string, notice: Notice) => {
      if (type === SESSION_EXPIRED) return;
      void showLiveChange(
        lastSynced.current,
        type,
        notice.counterpart,
        notice.listing,
      );
    });

    return () => {
      clearTimeout(offlineTimer);
      socket.disconnect();
    };
  }, [url, router]);

  return null;
}
