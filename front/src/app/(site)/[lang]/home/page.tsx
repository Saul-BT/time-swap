import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import MemberShell from "@/components/layout/MemberShell";
import LoggedHomeScreen from "@/components/logged-home/LoggedHomeScreen";
import MemberHomeLive from "@/components/logged-home/MemberHomeLive";
import { getMemberHome } from "@/data/member-home";
import { getDictionary, getLocale } from "@/i18n/dictionary";
import { localizePath, routeAlternates } from "@/i18n/routes";

export async function generateMetadata(): Promise<Metadata> {
  const { loggedHome } = await getDictionary();
  const locale = await getLocale();

  return {
    title: loggedHome.metadata.title,
    alternates: {
      canonical: localizePath(locale, "loggedHome"),
      languages: routeAlternates("loggedHome"),
    },
  };
}

export default async function LoggedHomePage() {
  const locale = await getLocale();
  const result = await getMemberHome();

  if (result.kind === "signedOut") {
    redirect(localizePath(locale, "signIn"));
  }
  if (result.kind === "sessionExpired") {
    redirect(`${localizePath(locale, "signIn")}?error=sessionExpired`);
  }

  await connection();
  const now = new Date();
  const { home } = result;

  return (
    <MemberShell
      current="home"
      unreadMessages={home.unreadMessages}
      initials={home.member.initials}
    >
      <LoggedHomeScreen home={home} now={now} />
      {process.env.REALTIME_URL ? (
        <MemberHomeLive
          url={process.env.REALTIME_URL}
          lastSyncedAt={home.sync.lastSyncedAt}
        />
      ) : null}
    </MemberShell>
  );
}
