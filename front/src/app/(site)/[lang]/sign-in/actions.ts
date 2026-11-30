"use server";

import { redirect } from "next/navigation";
import { isBackendError, type SignInErrorId } from "@/data/types";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { localizePath } from "@/i18n/routes";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session/tokens";

/**
 * The locale is bound by the page: `next/root-params` is not available
 * inside a Server Action.
 */
export async function signIn(
  locale: string,
  _formData: FormData,
): Promise<void> {
  const target = isLocale(locale) ? locale : DEFAULT_LOCALE;

  const backendUrl = process.env.BACKEND_URL;
  if (!backendUrl) {
    console.log("Error: BACKEND_URL undefined in .env"); //todo dont start the page if backend_url is not defined
    redirect(`${localizePath(target, "signIn")}?error=backendDown`);
  }

  const email = _formData.get('email');
  const password = _formData.get('password');

  try {
    const response = await fetch(
      `${backendUrl}/auth/login`,
      {
        method: 'POST',
        headers: {
        'Content-Type': 'application/json',
      },
        body: JSON.stringify({
          mail: email,
          password,
        }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.log("Login error: " + response.statusText);
      let error: SignInErrorId = "backendDown"; //default to generic error
      if (isBackendError(data) && data.error === 401 && data.message === "INVALID CREDENTIALS")
        error = "credentials";
      redirect(`${localizePath(target, "signIn")}?error=${error}`);
    }

    //save session cookies and redirect to profile
    const cookieStore = await cookies();

    cookieStore.set(
      SESSION_COOKIE.access,
      data.backend_tokens.access_token,
      sessionCookieOptions,
    );
    cookieStore.set(
      SESSION_COOKIE.refresh,
      data.backend_tokens.refresh_token,
      sessionCookieOptions,
    );
  }
  catch (err) {
    console.log("Sign in error: " + err);
    redirect(
      `${localizePath(target, "signIn")}?error=backendDown`,
    );
  };

  //redirect outside the try catch, otherwise it is caught as an exception
  redirect(`${localizePath(target, "loggedHome")}`);
}
