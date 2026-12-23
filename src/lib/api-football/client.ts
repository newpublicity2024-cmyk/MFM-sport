import type { ApiResponse } from "./types";
import { markUncacheable } from "@/lib/cache";

const API_BASE = "https://v3.football.api-sports.io";

// Either a plain revalidate (today's default) or an explicit cache mode.
//
// NOTE: the getters deliberately pass `revalidate` even though they are wrapped
// by the shared cache in `@/lib/cache`. `cache: "no-store"` would avoid
// double-caching, but it also opts the calling route out of static rendering,
// and these getters are read from ISR pages whose caching is doing real work.
// Several tiers holding the same bounded-age value is harmless; losing ISR is
// not. See the comment on `fixturesCached`.
export type FetchOpts =
  | number
  | {
      revalidate?: number;
      cache?: "no-store" | "force-cache";
      /**
       * Surface upstream failure instead of degrading to an empty array.
       *
       * `fetchApi` returns `[]` for three very different situations — no API key,
       * an HTTP error, and an API-level error such as an exhausted daily quota —
       * and none of them are distinguishable from "the call succeeded and there
       * was nothing to return". For a list on the homepage that conflation is
       * fine and even desirable: an empty carousel beats a broken page.
       *
       * For a page whose existence depends on the answer it is actively harmful.
       * A match page reading `[]` as "no such fixture" calls `notFound()` and
       * serves a 404, so a quota outage tells Google that real, indexed fixtures
       * are gone. 5xx says "temporary, come back"; 404 says "delete this". Set
       * this wherever a missing result would become a 404.
       */
      throwOnFailure?: boolean;
      /**
       * Upper bound on one upstream round-trip, in milliseconds. Defaults to
       * UPSTREAM_TIMEOUT_MS. A timeout is reported exactly like an HTTP error:
       * `[]`, or ApiFootballUnavailableError under `throwOnFailure`.
       */
      timeoutMs?: number;
    };

/**
 * How long one API-Football call may hold a page open. The API normally answers
 * in well under a second; without a bound, a stalled upstream held article and
 * competition pages for 35–95 s (measured on production, 17 September 2026)
 * until Vercel's own function limit cut them off as 504s. Every caller already
 * degrades gracefully on `[]`, so a timed-out call costs a missing widget, not
 * a hung page.
 */
export const UPSTREAM_TIMEOUT_MS = 4000;

/** Upstream is unreachable or refusing — distinct from "no results". */
export class ApiFootballUnavailableError extends Error {
  constructor(reason: string) {
    super(`API-Football unavailable: ${reason}`);
    this.name = "ApiFootballUnavailableError";
  }
}

/**
 * How long one instance stops calling API-Football after it refuses for quota.
 *
 * Once the daily plan is spent, every further call still costs a round-trip
 * and a log line and returns the same refusal: on 22 December 2026 the quota
 * ran out around 09:00 UTC and about 25,000 refused calls followed before
 * midnight. An instance that sees a daily-limit refusal waits
 * DAILY_LIMIT_PAUSE_MS before trying again; a per-minute rate limit is waited
 * out for a minute.
 */
export const RATE_LIMIT_PAUSE_MS = 60_000;

let pause: { until: number; reason: string; logged: boolean } | null = null;

/** For tests. */
export function resetQuotaPause(): void {
  pause = null;
}

/**
 * How long a "daily request limit reached" refusal pauses this instance.
 *
 * API-Football does not say when the daily quota comes back, and on this
 * account it does not come back at 00:00 UTC (refusals ran on past midnight on
 * Dec 23, 2026). So instead of guessing a reset time, the instance stays quiet
 * for 30 minutes and then lets one request through to see whether the quota is
 * back: at most ~48 probes per instance per day.
 */
export const DAILY_LIMIT_PAUSE_MS = 30 * 60_000;

/**
 * When a refusal should pause this instance, and until when — or null.
 *
 * Only a recent refusal counts. The Data Cache keeps whatever body
 * API-Football sent, refusals included, so a fetch can be answered by an old
 * cached refusal after the quota is back; letting that re-arm the pause would
 * keep the site dark. The response's own `Date` header tells the two apart: a
 * cached body keeps the date it was produced on.
 */
export function quotaPauseUntil(
  errors: unknown,
  status: number,
  responseDate: string | null,
  now: number,
): number | null {
  const produced = responseDate ? Date.parse(responseDate) : NaN;
  if (Number.isNaN(produced)) return null;
  const age = now - produced;

  const errs =
    errors && typeof errors === "object" && !Array.isArray(errors)
      ? (errors as Record<string, unknown>)
      : {};
  if (typeof errs.requests === "string" && errs.requests && age < DAILY_LIMIT_PAUSE_MS) {
    return produced + DAILY_LIMIT_PAUSE_MS;
  }
  if ((status === 429 || (typeof errs.rateLimit === "string" && errs.rateLimit)) && age < RATE_LIMIT_PAUSE_MS) {
    return produced + RATE_LIMIT_PAUSE_MS;
  }
  return null;
}

function headerOf(res: Response, name: string): string | null {
  return typeof res.headers?.get === "function" ? res.headers.get(name) : null;
}

export async function fetchApi<T>(
  endpoint: string,
  params: Record<string, string | number>,
  opts: FetchOpts = 60,
): Promise<T[]> {
  const apiKey = process.env.API_FOOTBALL_KEY;
  const throwOnFailure =
    typeof opts === "object" && opts !== null && opts.throwOnFailure === true;

  const failed = (reason: string): T[] => {
    if (throwOnFailure) throw new ApiFootballUnavailableError(reason);
    return markUncacheable([] as T[]);
  };

  if (!apiKey) {
    console.warn(`[API-Football] No API_FOOTBALL_KEY configured — returning empty for ${endpoint}`);
    return failed("no API key configured");
  }

  // The pause skips optional reads only. A read under `throwOnFailure` (the
  // match page's own fixture) still goes to fetch(): the Next Data Cache
  // answers it without an upstream call whenever it holds the response, which
  // is most of the time. Short-circuiting here also skipped that cache, so
  // every match page an instance rendered during a one-minute rate-limit
  // pause threw: ~880 errors on 23 December 2026 for pages whose data was
  // cached. When the cache misses, the read goes upstream as it did before the
  // pause existed, and a refusal still throws (a 5xx, not a 404).
  if (!throwOnFailure && pause && Date.now() < pause.until) {
    if (!pause.logged) {
      pause.logged = true;
      console.warn(
        `[API-Football] paused until ${new Date(pause.until).toISOString()} (${pause.reason}); no upstream calls from this instance until then`,
      );
    }
    return failed(`paused: ${pause.reason}`);
  }

  const url = new URL(endpoint, API_BASE);
  Object.entries(params).forEach(([key, value]) =>
    url.searchParams.set(key, String(value)),
  );

  const normalized = typeof opts === "number" ? { revalidate: opts } : opts;
  const init: RequestInit & { next?: { revalidate: number } } = {
    headers: { "x-apisports-key": apiKey },
    signal: AbortSignal.timeout(normalized.timeoutMs ?? UPSTREAM_TIMEOUT_MS),
  };
  if (normalized.cache) {
    // "no-store" and "next.revalidate" are mutually exclusive in Next.js.
    init.cache = normalized.cache;
  } else {
    init.next = { revalidate: normalized.revalidate ?? 60 };
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), init);
  } catch (error) {
    // AbortSignal.timeout rejects with a DOMException named "TimeoutError";
    // a DNS/TLS failure lands here too. Both are "upstream unavailable".
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error(`[API-Football] request failed for ${endpoint}: ${reason}`);
    return failed(reason);
  }

  if (!res.ok) {
    console.error(`[API-Football] ${res.status} ${res.statusText} for ${endpoint}`);
    const until = quotaPauseUntil(null, res.status, headerOf(res, "date"), Date.now());
    if (until) pause = { until, reason: `HTTP ${res.status}`, logged: false };
    return failed(`${res.status} ${res.statusText}`);
  }

  const data: ApiResponse<T[]> = await res.json();

  const errs = data.errors;
  const errEntries = Array.isArray(errs)
    ? errs
    : errs && typeof errs === "object"
      ? Object.entries(errs).filter(([, v]) => v != null && v !== "")
      : [];
  if (errEntries.length > 0) {
    console.error(
      `[API-Football] errors for ${endpoint} ${JSON.stringify(params)}: ${JSON.stringify(errs)}`,
    );
    // This is the branch a daily-quota exhaustion lands in: HTTP 200 with an
    // `errors` payload, which is exactly why it reads as an empty result.
    const until = quotaPauseUntil(errs, res.status, headerOf(res, "date"), Date.now());
    if (until) pause = { until, reason: JSON.stringify(errs), logged: false };
    return failed(JSON.stringify(errs));
  }

  return (data.response ?? []) as T[];
}
