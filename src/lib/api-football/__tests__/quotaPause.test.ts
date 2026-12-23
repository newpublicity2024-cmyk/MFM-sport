// Quota pause, uncacheable failures and settled fixtures.
//
// Measured on production, 22 December 2026: the API-Football plan ran out
// around 09:00 UTC and ~25,000 refused calls followed until midnight; the
// empty answers those refusals produced were then kept by the cache tiers
// for up to six hours; and most of the calls were `/fixtures?id=` for
// matches that had finished long ago, re-fetched every 30 seconds.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiFootballUnavailableError,
  DAILY_LIMIT_PAUSE_MS,
  RATE_LIMIT_PAUSE_MS,
  fetchApi,
  quotaPauseUntil,
  resetQuotaPause,
} from "../client";
import { isSettledFixture, SETTLE_AFTER_KICKOFF_MS } from "../fixtures";
import { isUncacheable, makeMemoizedJson, markUncacheable } from "@/lib/cache";
import type { ApiFixture } from "../types";

const NOON = Date.parse("2026-12-22T12:00:00Z");
const DAILY = { requests: "You have reached the request limit for the day" };
const PER_MINUTE = { rateLimit: "Too many requests. Your rate limit is 300 requests per minute." };

describe("quotaPauseUntil", () => {
  it("pauses 30 minutes on a fresh daily-limit refusal, then lets one call probe", () => {
    const until = quotaPauseUntil(DAILY, 200, new Date(NOON).toUTCString(), NOON);
    expect(until).toBe(NOON + DAILY_LIMIT_PAUSE_MS);
    expect(DAILY_LIMIT_PAUSE_MS).toBe(30 * 60_000);
  });

  it("does not wait for 00:00 UTC (the quota does not reset then on this account)", () => {
    const late = Date.parse("2026-12-22T23:50:00Z");
    expect(quotaPauseUntil(DAILY, 200, new Date(late).toUTCString(), late)).toBe(
      late + DAILY_LIMIT_PAUSE_MS,
    );
  });

  it("ignores an old refusal served from the Data Cache", () => {
    const old = new Date(NOON - DAILY_LIMIT_PAUSE_MS - 1000).toUTCString();
    expect(quotaPauseUntil(DAILY, 200, old, NOON)).toBeNull();
    const yesterday = new Date(NOON - 86400_000).toUTCString();
    expect(quotaPauseUntil(DAILY, 200, yesterday, NOON)).toBeNull();
  });

  it("ignores a refusal with no Date header (cannot tell its age)", () => {
    expect(quotaPauseUntil(DAILY, 200, null, NOON)).toBeNull();
  });

  it("pauses a minute on a fresh per-minute rate limit or HTTP 429", () => {
    const date = new Date(NOON).toUTCString();
    expect(quotaPauseUntil(PER_MINUTE, 200, date, NOON)).toBe(NOON + RATE_LIMIT_PAUSE_MS);
    expect(quotaPauseUntil(null, 429, date, NOON)).toBe(NOON + RATE_LIMIT_PAUSE_MS);
  });

  it("does not pause on a stale per-minute refusal", () => {
    const old = new Date(NOON - 5 * 60_000).toUTCString();
    expect(quotaPauseUntil(PER_MINUTE, 200, old, NOON)).toBeNull();
  });

  it("does not pause on other API errors", () => {
    const date = new Date(NOON).toUTCString();
    expect(quotaPauseUntil({ plan: "Free plans do not have access" }, 200, date, NOON)).toBeNull();
    expect(quotaPauseUntil([], 200, date, NOON)).toBeNull();
  });
});

describe("fetchApi pause", () => {
  const originalKey = process.env.API_FOOTBALL_KEY;

  beforeEach(() => {
    process.env.API_FOOTBALL_KEY = "test-key";
    resetQuotaPause();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.API_FOOTBALL_KEY = originalKey;
    resetQuotaPause();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function respond(body: unknown, date: string | null) {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: new Headers(date ? { date } : {}),
      json: async () => body,
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("stops calling upstream after today's daily-limit refusal", async () => {
    const fetchMock = respond({ errors: DAILY, response: [] }, new Date().toUTCString());

    const first = await fetchApi("/fixtures", { id: 1 });
    expect(first).toEqual([]);
    expect(isUncacheable(first)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await fetchApi("/fixtures", { id: 2 });
    expect(second).toEqual([]);
    expect(isUncacheable(second)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1); // paused: no second call

    // A must-have read still goes to fetch() (the Data Cache answers it when
    // it can); here the mocked upstream refuses again, so it throws.
    await expect(fetchApi("/fixtures", { id: 3 }, { throwOnFailure: true })).rejects.toBeInstanceOf(
      ApiFootballUnavailableError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("serves a must-have read during a per-minute pause instead of throwing", async () => {
    const now = new Date().toUTCString();
    const fixture = { fixture: { id: 7 } };
    const fetchMock = vi
      .fn()
      // 1st call: the per-minute refusal that arms the pause.
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: new Headers({ date: now }),
        json: async () => ({ errors: PER_MINUTE, response: [] }),
      })
      // 2nd call: what the Data Cache (or upstream) returns for the match page.
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: new Headers({ date: now }),
        json: async () => ({ errors: [], response: [fixture] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    await fetchApi("/standings", { league: 1, season: 2026 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Optional read: skipped while paused.
    expect(await fetchApi("/fixtures", { team: 1, last: 6 })).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Must-have read: goes through and returns the fixture.
    await expect(fetchApi("/fixtures", { id: 7 }, { throwOnFailure: true })).resolves.toEqual([
      fixture,
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps calling when the refusal is an old cached body", async () => {
    const yesterday = new Date(Date.now() - 86400_000).toUTCString();
    const fetchMock = respond({ errors: DAILY, response: [] }, yesterday);
    await fetchApi("/fixtures", { id: 1 });
    await fetchApi("/fixtures", { id: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a real empty answer is not marked as a failure", async () => {
    respond({ errors: [], response: [] }, new Date().toUTCString());
    const result = await fetchApi("/fixtures", { date: "2026-12-22" });
    expect(result).toEqual([]);
    expect(isUncacheable(result)).toBe(false);
  });
});

describe("memo tier and failures", () => {
  it("does not remember a value marked uncacheable", async () => {
    const inner = vi.fn(async (_k: string, _o: unknown, f: () => Promise<unknown>) => f());
    const memo = makeMemoizedJson(inner as never);
    const fetcher = vi.fn(async () => markUncacheable([] as number[]));
    await memo("k", { ttlSeconds: 3600 }, fetcher);
    await memo("k", { ttlSeconds: 3600 }, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("remembers only what keepIf accepts", async () => {
    const inner = vi.fn(async (_k: string, _o: unknown, f: () => Promise<unknown>) => f());
    const memo = makeMemoizedJson(inner as never);
    let value = "moving";
    const fetcher = vi.fn(async () => value);
    const opts = { ttlSeconds: 3600, keepIf: (v: unknown) => v === "settled" };
    await memo("k", opts, fetcher);
    await memo("k", opts, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
    value = "settled";
    await memo("k", opts, fetcher);
    await memo("k", opts, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

describe("isSettledFixture", () => {
  const fx = (short: string, kickoffMsAgo: number): ApiFixture =>
    ({
      fixture: { status: { short }, timestamp: Math.floor((NOON - kickoffMsAgo) / 1000) },
    }) as unknown as ApiFixture;

  it("is true for a match finished well after kick-off", () => {
    expect(isSettledFixture(fx("FT", SETTLE_AFTER_KICKOFF_MS + 60_000), NOON)).toBe(true);
    expect(isSettledFixture(fx("PEN", 86400_000), NOON)).toBe(true);
    expect(isSettledFixture(fx("CANC", 86400_000), NOON)).toBe(true);
  });

  it("is false shortly after the whistle, when stats are still corrected", () => {
    expect(isSettledFixture(fx("FT", 2 * 3600_000), NOON)).toBe(false);
  });

  it("is false for anything that can still change", () => {
    for (const s of ["NS", "TBD", "1H", "HT", "2H", "PST", "SUSP", "ABD"]) {
      expect(isSettledFixture(fx(s, 86400_000), NOON)).toBe(false);
    }
    expect(isSettledFixture(undefined, NOON)).toBe(false);
  });
});

describe("getFixtureById id guard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns null for a non-numeric id without calling upstream", async () => {
    const { getFixtureById } = await import("../fixtures");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(getFixtureById(Number("zzprobe"))).resolves.toBeNull();
    await expect(getFixtureById(-3)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
