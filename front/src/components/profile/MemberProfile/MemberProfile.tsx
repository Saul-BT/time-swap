import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import SkillChipList from "@/components/ui/SkillChipList";
import type { ListingMode, PublicProfile } from "@/data/types";
import { getDictionary, getLocale } from "@/i18n/dictionary";
import { localizePath } from "@/i18n/routes";
import { interpolate } from "@/lib/i18n/interpolate";
import {
  MemberProfileActions,
  MemberProfileAvatar,
  MemberProfileIdentity,
  MemberProfileQuote,
  MemberProfileRoot,
} from "./MemberProfile.style";
import { memberProfileClasses } from "./MemberProfile.util";

export type MemberProfileProps = { profile: PublicProfile };

export default async function MemberProfile({ profile }: MemberProfileProps) {
  const { profile: copy, listings } = await getDictionary();
  const locale = await getLocale();
  const modes: Record<string, string> = listings.mode;
  const modalities = profile.modalities.map(
    (modality) => modes[modality as ListingMode] ?? modality,
  );
  const context = [profile.areaZone, modalities.join(", ")]
    .filter(Boolean)
    .join(" · ");

  return (
    <MemberProfileRoot
      className={memberProfileClasses.root}
      component="article"
    >
      {profile.isOwnProfile ? (
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
          {copy.ownProfile}
        </Typography>
      ) : null}

      <MemberProfileIdentity
        className={memberProfileClasses.identity}
        direction="row"
        spacing={2}
      >
        <MemberProfileAvatar
          className={memberProfileClasses.avatar}
          aria-hidden
        >
          {profile.name.charAt(0).toUpperCase()}
        </MemberProfileAvatar>
        <Box>
          <Typography variant="h5" component="h1">
            {profile.name}
          </Typography>
          {context ? (
            <Typography variant="body2" color="textSecondary">
              {context}
            </Typography>
          ) : null}
          {profile.verified ? (
            <Typography variant="overline" component="p">
              {copy.verified}
            </Typography>
          ) : null}
        </Box>
      </MemberProfileIdentity>

      {profile.presentation ? (
        <>
          <Typography variant="overline" component="h2" color="textSecondary">
            {copy.aboutTitle}
          </Typography>
          <MemberProfileQuote className={memberProfileClasses.quote}>
            {profile.presentation}
          </MemberProfileQuote>
        </>
      ) : null}

      <MemberProfileActions className={memberProfileClasses.actions}>
        {profile.skills.length > 0 ? (
          <Box>
            <Typography variant="overline" component="h2" color="textSecondary">
              {copy.skillsTitle}
            </Typography>
            <SkillChipList
              label={interpolate(copy.skillsLabel, { name: profile.name })}
              items={profile.skills}
            />
          </Box>
        ) : null}

        {profile.interests.length > 0 ? (
          <Box>
            <Typography variant="overline" component="h2" color="textSecondary">
              {copy.interestsTitle}
            </Typography>
            <SkillChipList
              label={interpolate(copy.interestsLabel, { name: profile.name })}
              items={profile.interests}
            />
          </Box>
        ) : null}

        <Box>
          <Typography variant="overline" component="h2" color="textSecondary">
            {copy.listingsTitle}
          </Typography>
          {profile.activeListings.length > 0 ? (
            <Stack component="ul" spacing={1} sx={{ listStyle: "none", p: 0 }}>
              {profile.activeListings.map((listing) => (
                <li key={listing.id}>
                  <Link
                    href={localizePath(locale, "listingDetail", {
                      id: String(listing.id),
                    })}
                  >
                    {listing.title}
                  </Link>
                </li>
              ))}
            </Stack>
          ) : (
            <Typography variant="body2">{copy.noListings}</Typography>
          )}
        </Box>

        <Box>
          <Typography variant="overline" component="h2" color="textSecondary">
            {copy.reputationTitle}
          </Typography>
          <Typography variant="body2">{copy.noReputation}</Typography>
        </Box>

        <Button href={localizePath(locale, "loggedHome")} variant="outlined">
          {copy.backLink}
        </Button>
      </MemberProfileActions>
    </MemberProfileRoot>
  );
}
