import { cookies } from "next/headers";
import type { PublicProfileResult } from "./types";

/**
 * The token is sent when there is one, because the backend shows a member
 * and the profile owner more than it shows a visitor.
 */
export async function getPublicProfile(
  memberId: string,
): Promise<PublicProfileResult> {
  if (!/^\d+$/.test(memberId)) {
    return { ok: false, reason: "notFound" };
  }

  const token = (await cookies()).get("accessToken")?.value;
  const response = await fetch(
    `${process.env.BACKEND_URL}/profile/${memberId}`,
    {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  );

  if (response.status === 401) {
    return { ok: false, reason: "signInRequired" };
  }

  if (!response.ok) {
    console.log("Error while fetching profile: ", response.status);
    return { ok: false, reason: "notFound" };
  }

  return { ok: true, profile: await response.json() };
}
