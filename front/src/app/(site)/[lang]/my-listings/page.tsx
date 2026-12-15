import { Button, Grid, Stack, TextField, Typography } from "@mui/material";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Section from "@/components/layout/Section";
import SiteFooter from "@/components/layout/SiteFooter";
import SiteHeader from "@/components/layout/SiteHeader";
import FormNotice from "@/components/ui/FormNotice";
import ListingCard from "@/components/ui/ListingCard";
import { getMyListings } from "@/data/listings";
import { isMyListingsErrorId, LISTING_ACTIONS } from "@/data/my-listings";
import type { ListingStatus } from "@/data/types";
import { getDictionary, getLocale } from "@/i18n/dictionary";
import { localizePath } from "@/i18n/routes";
import { interpolate } from "@/lib/i18n/interpolate";
import { bareList } from "@/theme/rules";
import { changeListingStatus } from "./actions";

const STATUS_FILTERS: readonly ListingStatus[] = [
  "active",
  "paused",
  "expired",
  "removed",
];

type MyListingsPageProps = {
  searchParams: Promise<{ status?: string; error?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const { myListings } = await getDictionary();
  return { title: myListings.title };
}

export default async function MyListingsPage({
  searchParams,
}: MyListingsPageProps) {
  const { status: requested, error: reported } = await searchParams;
  const status = STATUS_FILTERS.find((item) => item === requested);
  const error = isMyListingsErrorId(reported) ? reported : undefined;

  const { myListings } = await getDictionary();
  const locale = await getLocale();
  const listings = await getMyListings(status);

  if (!listings) {
    redirect(localizePath(locale, "signIn"));
  }

  const pageHref = localizePath(locale, "myListings");
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const changeStatus = changeListingStatus.bind(null, locale);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return (
    <>
      <SiteHeader />
      <main>
        <Section>
          <Typography variant="h2" gutterBottom>
            {myListings.title}
          </Typography>
          <Typography variant="body1" sx={{ mb: 3, maxWidth: 640 }}>
            {myListings.lead}
          </Typography>

          {error ? (
            <FormNotice tone="error" title={myListings.errors[error].title}>
              {myListings.errors[error].body}
            </FormNotice>
          ) : null}

          <Stack
            component="nav"
            aria-label={myListings.filtersLabel}
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ flexWrap: "wrap", mb: 4 }}
          >
            <Button
              variant={status ? "outlined" : "contained"}
              href={pageHref}
              aria-current={status ? undefined : "page"}
            >
              {myListings.status.all}
            </Button>
            {STATUS_FILTERS.map((item) => (
              <Button
                key={item}
                variant={item === status ? "contained" : "outlined"}
                href={`${pageHref}?status=${item}`}
                aria-current={item === status ? "page" : undefined}
              >
                {myListings.status[item]}
              </Button>
            ))}
          </Stack>

          {listings.length === 0 ? (
            <Typography variant="body1" sx={{ mb: 4 }}>
              {myListings.empty}
            </Typography>
          ) : (
            <Grid container component="ul" spacing={2.5} sx={bareList}>
              {listings.map((listing) => (
                <Grid
                  key={String(listing.id)}
                  component="li"
                  size={{ xs: 12, sm: 6, md: 4 }}
                  sx={{ display: "flex", minWidth: 0 }}
                >
                  <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      variant="overline"
                      component="p"
                      color="textSecondary"
                    >
                      {myListings.status[listing.status]}
                      {listing.expiresAt
                        ? ` · ${interpolate(myListings.expiresOn, {
                            date: dateFormat.format(
                              new Date(listing.expiresAt),
                            ),
                          })}`
                        : null}
                    </Typography>
                    <ListingCard listing={listing} />
                    {LISTING_ACTIONS[listing.status].length > 0 ? (
                      <Stack
                        role="group"
                        aria-label={`${myListings.actionsLabel}: ${listing.title}`}
                        direction="row"
                        spacing={1}
                        useFlexGap
                        sx={{ flexWrap: "wrap", alignItems: "flex-end" }}
                      >
                        {LISTING_ACTIONS[listing.status].map((action) => (
                          <Stack
                            key={action}
                            component="form"
                            action={changeStatus}
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: "flex-end" }}
                          >
                            <input type="hidden" name="id" value={listing.id} />
                            <input type="hidden" name="action" value={action} />
                            <input
                              type="hidden"
                              name="filter"
                              value={status ?? ""}
                            />
                            {action === "renew" ? (
                              <TextField
                                type="date"
                                name="expiresAt"
                                label={myListings.renewUntilLabel}
                                size="small"
                                required
                                slotProps={{
                                  inputLabel: { shrink: true },
                                  htmlInput: { min: tomorrow },
                                }}
                              />
                            ) : null}
                            <Button
                              type="submit"
                              variant="outlined"
                              size="small"
                            >
                              {myListings.actions[action]}
                            </Button>
                          </Stack>
                        ))}
                      </Stack>
                    ) : null}
                  </Stack>
                </Grid>
              ))}
            </Grid>
          )}

          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{ mt: 4 }}
          >
            <Button variant="contained" href={localizePath(locale, "createAd")}>
              {myListings.publish}
            </Button>
            <Button
              variant="outlined"
              href={localizePath(locale, "loggedHome")}
            >
              {myListings.back}
            </Button>
          </Stack>
        </Section>
      </main>
      <SiteFooter />
    </>
  );
}
