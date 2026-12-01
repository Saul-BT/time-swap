"use server";

import { PreferencesInput, type RegisterInput, type RegisterResult } from "@/data/types";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session/tokens";

/**
 * Returns a result instead of redirecting: the wizard keeps the typed values
 * in client state, and a navigation would discard them.
 */
export async function register(
  _locale: string,
  _input: RegisterInput,
): Promise<RegisterResult> {
  const backendUrl = process.env.BACKEND_URL;
  if (!backendUrl) {
    console.log("Error: BACKEND_URL undefined in .env"); //todo dont start the page if backend_url is not defined
    return {
      ok: false,
      error: 'backendDown'
    }
  }
  
  try {
    const response = await fetch(
      `${backendUrl}/auth/register`,
      {
        method: 'POST',
        headers: {
          'Accept-Language': _locale,
          'Content-Type': 'application/json',
      },
        body: JSON.stringify({
          mail: _input.email,
          name: _input.fullName,
          nickname: _input.nickname,
          postalCode: _input.postalCode,
          password: _input.password,
          repeatPassword: _input.confirmPassword
        }),
    });
  
    const data = await response.json();
  
    if (!response.ok) {
      console.log(`Register error ${response.status}: ${response.statusText}`);
      if (response.status === 400) {
        return {
          ok: false,
          error: 'invalid'
        }
      }
      else if (response.status === 409) {
        return {
          ok: false,
          error: 'mailTaken'
        }
      }
      else if (response.status === 429) {
        return {
          ok: false,
          error: 'tooManyAttempts'
        }
      }
      //default to generic error
      return {
        ok: false,
        error: 'backendDown'
      }
    }
  
    if (response.status !== 201 || response.statusText !== 'Created') {
      console.log(`Register unexpected output ${response.status}: ${response.statusText}`);
      return {
        ok: false,
        error: 'invalid'
      }
    }

    //save session cookies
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
    return { ok: true };
  }
  catch (err) {
    console.log("Register error: " + err);
    return {
      ok: false,
      error: 'backendDown' //default err
    }
  };
}

//todo move to another file?
export async function updatePreferences(
  _locale: string,
  _input: PreferencesInput,
): Promise<RegisterResult>
{
  const backendUrl = process.env.BACKEND_URL;
  if (!backendUrl) {
    console.log("Error: BACKEND_URL undefined in .env"); //todo dont start the page if backend_url is not defined
    return {
      ok: false,
      error: 'backendDown'
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get('accessToken')?.value;

  const response = await fetch(
    `${backendUrl}/user/update-user`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        interests: _input.interests,
        skills: _input.skills
      }),
    },
  );
  
  await response.json();

  if (!response.ok) {
    console.log(`Update Preferences error ${response.status}: ${response.statusText}`);
    if (response.status === 400) {
      return {
        ok: false,
        error: 'invalid'
      }
    }
      else if (response.status === 429) {
        return {
          ok: false,
          error: 'tooManyAttempts'
        }
      }
      //default to generic error
      return {
        ok: false,
        error: 'backendDown'
      }
  }

  if (response.status !== 200 || response.statusText !== 'OK') {
    console.log(`Update preferences unexpected output ${response.status}: ${response.statusText}`);
    return {
      ok: false,
      error: 'invalid'
    }
  }

  return { ok: true };
}
