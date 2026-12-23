import { notFound } from "next/navigation";
import { routing, type Locale } from "./routing";

export function isServedLocale(value: string): value is Locale {
  return (routing.locales as readonly string[]).includes(value);
}

/**
 * 404 at once when the `[locale]` segment is not a served locale.
 *
 * The middleware matcher skips any path with a dot in it, so a probe such as
 * `/ee70ebee23d6.flv` reaches the app as `[locale] = "ee70ebee23d6.flv"`.
 * `[locale]/layout.tsx` rejects it, but Next renders layouts and the page in
 * parallel: before this guard the home page had already started its
 * API-Football and Payload reads for every such probe (seen on production,
 * Dec 23 2026: four `/leagues` calls per `.avi`/`.flv`/`.webm` hit). Call this
 * first in any page or layout under `[locale]` that fetches data.
 */
export function assertLocale(value: string): Locale {
  if (!isServedLocale(value)) notFound();
  return value;
}
