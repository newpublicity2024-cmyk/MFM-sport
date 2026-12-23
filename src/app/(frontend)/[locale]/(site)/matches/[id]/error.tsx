"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * What a reader sees when a match page cannot be built.
 *
 * Almost always the cause is API-Football refusing the match's own data (the
 * daily quota is spent and this fixture has no cached copy yet). Before this
 * boundary the error fell through to the locale-wide one, outside the site
 * layout: no header, no footer, and a generic "something went wrong".
 *
 * Sitting inside the site layout keeps the navigation, and the message says
 * what actually happened. The response stays a 5xx on purpose: it tells
 * search engines the page is temporarily down and to come back, rather than
 * indexing an empty match page.
 */
export default function MatchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("match");
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale ?? "ar";

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="container flex min-h-[50vh] max-w-2xl flex-col items-center justify-center gap-4 py-8 text-center">
      <h1 className="text-2xl font-bold">{t("unavailableTitle")}</h1>
      <p className="text-muted-foreground">{t("unavailableBody")}</p>
      <div className="flex gap-3">
        <button onClick={() => reset()} className="rounded-md border px-4 py-2 hover:bg-muted">
          {t("retry")}
        </button>
        <Link href={`/${locale}/matches`} className="rounded-md border px-4 py-2 hover:bg-muted">
          {t("allMatches")}
        </Link>
      </div>
    </div>
  );
}
