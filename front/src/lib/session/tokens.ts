/** Cookie names shared by sign-in, register, the proxy and the data layer. */
export const SESSION_COOKIE = {
  access: "accessToken",
  refresh: "refreshToken",
} as const;

/** Refresh a little before the access token actually expires. */
const EXPIRY_MARGIN_MS = 30_000;

export type BackendTokens = {
  access_token: string;
  refresh_token: string;
};

/**
 * Reads `exp` without verifying the signature: the backend verifies every
 * request. This only decides whether it is worth refreshing first.
 */
export function tokenExpiry(token: string): number | undefined {
  const [, payload] = token.split(".");
  if (!payload) return undefined;
  try {
    const { exp } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export function isExpired(token: string | undefined, now = Date.now()) {
  if (!token) return true;
  const expiry = tokenExpiry(token);
  return expiry === undefined || expiry - EXPIRY_MARGIN_MS <= now;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

/**
 * @example await refreshTokens(process.env.BACKEND_URL, refreshToken) // { access_token, refresh_token } | null
 */
export async function refreshTokens(
  backendUrl: string,
  refreshToken: string,
): Promise<BackendTokens | null> {
  try {
    const response = await fetch(`${backendUrl}/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Refresh ${refreshToken}` },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      backend_tokens?: BackendTokens;
    };
    return data.backend_tokens ?? null;
  } catch {
    return null;
  }
}
