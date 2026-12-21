import { Button, Typography } from "@mui/material";
import { redirect } from "next/navigation";
import Section from "@/components/layout/Section";
import SiteFooter from "@/components/layout/SiteFooter";
import SiteHeader from "@/components/layout/SiteHeader";
import MemberProfile from "@/components/profile/MemberProfile";
import { getPublicProfile } from "@/data/profile";
import { getDictionary, getLocale } from "@/i18n/dictionary";
import { localizePath } from "@/i18n/routes";

export default async function MemberProfilePage({
  params,
}: PageProps<"/[lang]/profile/[memberId]">) {
  const { memberId } = await params;
  const result = await getPublicProfile(memberId);
  const locale = await getLocale();

  if (!result.ok && result.reason === "signInRequired") {
    redirect(localizePath(locale, "signIn"));
  }

  const { profile } = await getDictionary();

  return (
    <>
      <SiteHeader />
      <main>
        <Section>
          {result.ok ? (
            <MemberProfile profile={result.profile} />
          ) : (
            <>
              <Typography variant="h2" component="h1" gutterBottom>
                {profile.notFoundTitle}
              </Typography>
              <Typography variant="body1" sx={{ mb: 3 }}>
                {profile.notFoundBody}
              </Typography>
              <Button href={`/${locale}`} variant="outlined">
                {profile.backLink}
              </Button>
            </>
          )}
        </Section>
      </main>
      <SiteFooter />
    </>
  );
}
