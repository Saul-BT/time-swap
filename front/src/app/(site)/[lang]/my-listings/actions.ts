"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isListingAction } from "@/data/my-listings";
import type { MyListingsErrorId } from "@/data/types";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { localizePath } from "@/i18n/routes";

/**
 * The locale is bound by the page: `next/root-params` is not available
 * inside a Server Action. The form also sends the active filter, so the
 * page comes back with the same view.
 */
export async function changeListingStatus(
  locale: string,
  formData: FormData,
): Promise<void> {
  const target = isLocale(locale) ? locale : DEFAULT_LOCALE;
  const filter = formData.get("filter");
  const query = new URLSearchParams();

  if (typeof filter === "string" && filter) {
    query.set("status", filter);
  }

  const backTo = (error?: MyListingsErrorId) => {
    if (error) {
      query.set("error", error);
    }
    const search = query.toString();
    const pageHref = localizePath(target, "myListings");
    return search ? `${pageHref}?${search}` : pageHref;
  };

  const token = (await cookies()).get("accessToken")?.value;

  if (!token) {
    redirect(localizePath(target, "signIn"));
  }

  const id = Number(formData.get("id"));
  const action = formData.get("action");

  if (!Number.isInteger(id) || id < 1 || !isListingAction(action)) {
    redirect(backTo("failed"));
  }

  let body: string | undefined;

  if (action === "renew") {
    const day = formData.get("expiresAt");
    const expiresAt = new Date(`${day}T23:59:59.000Z`);

    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      redirect(backTo("invalidDate"));
    }

    body = JSON.stringify({ expiresAt: expiresAt.toISOString() });
  }

  let status: number;

  try {
    const response = await fetch(
      `${process.env.BACKEND_URL}/listing/${id}/${action}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body,
      },
    );
    status = response.status;
  } catch (err) {
    console.log(`Listing ${action} error: ${err}`);
    redirect(backTo("failed"));
  }

  if (status === 401) {
    redirect(localizePath(target, "signIn"));
  }

  if (status === 409 && action === "resume") {
    redirect(backTo("mustRenew"));
  }

  if (status < 200 || status >= 300) {
    console.log(`Listing ${action} error: ${status}`);
    redirect(backTo("failed"));
  }

  redirect(backTo());
}
