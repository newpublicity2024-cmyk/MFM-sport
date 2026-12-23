import type { Metadata } from "next";
import type { Competition, Config } from "@/payload-types";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getFixturesByDateForLeagues } from "@/lib/api-football/fixtures";
import { getCompetitions, getOurLeagueIds } from "@/lib/payload/queries";
import { MatchList } from "@/components/football/MatchList";
import { DateStrip } from "@/components/football/DateStrip";
import { CompetitionFilter } from "@/components/football/CompetitionFilter";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ date?: string; league?: string }>;
};

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidDate(s: string | undefined): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function isValidLeague(s: string | undefined): s is string {
  return typeof s === "string" && /^\d+$/.test(s);
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { date, league } = await searchParams;
  const t = await getTranslations({ locale, namespace: "match" });
  // A day/league variant is a filter of the same page, not a page of its own:
  // canonical to the bare route and keep crawlers from indexing or following
  // it — the date strip alone spawns an unbounded URL space otherwise.
  const filtered = Boolean(date || league);
  return {
    title: `${t("today")} | MFM Sport`,
    description: t("listingDescription"),
    alternates: { canonical: `/${locale}/matches` },
    ...(filtered ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function MatchesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { date: rawDate, league: rawLeague } = await searchParams;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "match" });
  const tComp = await getTranslations({ locale, namespace: "competition" });

  const selectedDate = isValidDate(rawDate) ? rawDate : todayISO();
  const selectedLeague = isValidLeague(rawLeague) ? rawLeague : null;

  const [competitionsResult, ourLeagueIds] = await Promise.all([
    getCompetitions(locale as Config["locale"]),
    getOurLeagueIds(),
  ]);
  const ourFixtures = await getFixturesByDateForLeagues(selectedDate, ourLeagueIds);

  const fixtures = selectedLeague
    ? ourFixtures.filter((f) => String(f.league.id) === selectedLeague)
    : ourFixtures;

  const basePath = `/${locale}/matches`;

  return (
    <div className="container py-8">
      <h1 className="text-2xl font-bold mb-6">{t("today")}</h1>

      <DateStrip
        selected={selectedDate}
        locale={locale}
        basePath={basePath}
        league={selectedLeague ?? undefined}
      />

      <CompetitionFilter
        competitions={competitionsResult.docs.map((c: Competition) => ({
          id: c.id,
          name: c.name,
          apiFootballId: c.apiFootballId,
        }))}
        selectedLeague={selectedLeague}
        date={selectedDate}
        basePath={basePath}
        allLabel={tComp("allCompetitions")}
        locale={locale}
      />

      {fixtures.length > 0 ? (
        <MatchList fixtures={fixtures} locale={locale} />
      ) : (
        <p className="text-muted-foreground text-center py-8">{t("noMatches")}</p>
      )}
    </div>
  );
}
