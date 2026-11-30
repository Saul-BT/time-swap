import { type NextRequest, NextResponse } from "next/server";
import { isLocale, LOCALES } from "@/i18n/config";
import { localizedSlugPairs, matchPath } from "@/i18n/routes";
import { negotiateLocale } from "@/lib/i18n/negotiateLocale";
import {
  isExpired,
  refreshTokens,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/session/tokens";

/**
 * Server Components cannot write cookies, so an expired access token is
 * swapped here, before the page renders. The new cookies go both to the
 * browser and to this same request.
 */
async function refreshSession(
  request: NextRequest,
): Promise<NextResponse | undefined> {
  const access = request.cookies.get(SESSION_COOKIE.access)?.value;
  const refresh = request.cookies.get(SESSION_COOKIE.refresh)?.value;
  const backendUrl = process.env.BACKEND_URL;
  if (!refresh || !backendUrl || !isExpired(access)) return undefined;

  const tokens = await refreshTokens(backendUrl, refresh);
  if (!tokens) return undefined;

  request.cookies.set(SESSION_COOKIE.access, tokens.access_token);
  request.cookies.set(SESSION_COOKIE.refresh, tokens.refresh_token);
  const response = NextResponse.next({
    request: { headers: request.headers },
  });
  response.cookies.set(
    SESSION_COOKIE.access,
    tokens.access_token,
    sessionCookieOptions,
  );
  response.cookies.set(
    SESSION_COOKIE.refresh,
    tokens.refresh_token,
    sessionCookieOptions,
  );
  return response;
}

/**
 * Two jobs, both about the locale segment. A request without one is sent to
 * the best supported locale. A request that reaches a folder slug in a locale
 * whose public slug is different is sent to the public one, so each page has a
 * single URL per language. `proxy.ts` is Next 16's name for the former
 * `middleware.ts`.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasLocale = LOCALES.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );

  if (hasLocale) {
    for (const { folderPath, publicPath } of localizedSlugPairs()) {
      const params = matchPath(folderPath, pathname);

      if (params) {
        const url = request.nextUrl.clone();
        url.pathname = publicPath.replace(
          /:(\w+)/g,
          (_, name: string) => params[name],
        );

        return NextResponse.redirect(url, 308);
      }
    }

    return refreshSession(request);
  }

  const preferred = request.cookies.get("NEXT_LOCALE")?.value;
  const locale =
    preferred && isLocale(preferred)
      ? preferred
      : negotiateLocale(request.headers.get("accept-language"));

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname}`;

  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next|brand-book|favicon.ico|.*\\.[^/]*$).*)"],
};
