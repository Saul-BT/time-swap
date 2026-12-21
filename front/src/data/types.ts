import type { LinkTarget } from "@/i18n/routes";
import type { Dictionary } from "@/i18n/types";

/**
 * Ids are derived from the dictionary shape, so an id without a translation,
 * or a translation without an id, fails the build instead of rendering empty.
 */

export type ListingKind = keyof Dictionary["listings"]["kind"];

export type ListingMode = keyof Dictionary["listings"]["mode"];

export type Listing = {
  id: number;
  kind: ListingKind;
  mode: ListingMode;
  /** Author-written text. Not translated. */
  title: string;
  /** Author-written text. Not translated. */
  summary: string;
  byline: string;
  /** Free text such as `"1 h + material"`, not a number. */
  hours: string;
};

/** `label` is the accessible name of the list, not a filter. */
export type FilterId = Exclude<keyof Dictionary["hero"]["filters"], "label">;

export type Filter = {
  id: FilterId;
  active?: boolean;
};

export type CategoryId = keyof Dictionary["categories"]["items"];

export type LedgerFactId = keyof Dictionary["howItWorks"]["facts"];

export type Member = {
  id: string;
  name: string;
  initial: string;
  /** Area and exchange count, as one line. */
  context: string;
  /** Member-written text. Not translated. */
  quote: string;
  skills: readonly string[];
};

/** What `GET /profile/:userId` returns, already filtered for whoever asks. */
export type PublicProfile = {
  id: number;
  /** Member-written text. Not translated. */
  name: string;
  /** Member-written text. Not translated. */
  presentation: string | null;
  areaZone: string | null;
  modalities: string[];
  skills: string[];
  interests: string[];
  verified: boolean;
  isOwnProfile: boolean;
  activeListings: { id: number; title: string }[];
  reputation: { hasHistory: boolean };
};

export type PublicProfileResult =
  | { ok: true; profile: PublicProfile }
  | { ok: false; reason: "notFound" | "signInRequired" };

export type NavigationLinkId = keyof Dictionary["nav"];
export type FooterLinkId = keyof Dictionary["footer"]["links"];

export type NavigationLink = {
  id: Exclude<NavigationLinkId, "label" | "signUp">;
  /** Resolved per locale with `localizePath`. */
  target: LinkTarget;
};

export type FooterLink = {
  id: FooterLinkId;
  href: string;
};

export type SignInErrorId = keyof Dictionary["signIn"]["errors"];

export type RegisterErrorId = keyof Dictionary["register"]["errors"];

export type RegisterInput = {
  fullName: string;
  nickname: string;
  email: string;
  password: string;
  confirmPassword: string;
  postalCode: string;
};

export type PreferencesInput = {
  interests: Array<number>;
  skills: Array<number>;
};

export type RegisterResult =
  | { ok: true }
  | { ok: false; error: RegisterErrorId };

export type BackendError = {
  error: number;
  message: string;
};

export function isBackendError(value: unknown): value is BackendError {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    "message" in value
  );
}
