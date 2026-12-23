"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * What a reader sees when a match page fails during client-side navigation.
 *
 * An API-Football refusal does not reach here: the page renders its own
 * "unavailable" notice for that. And a server render that throws under ISR
 * gets Vercel's static 500 page, never this boundary. What is left is an
 * error while moving between pages in the browser; this boundary keeps the
 * site's header and footer around the message, where the locale-wide one
 * does not.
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
