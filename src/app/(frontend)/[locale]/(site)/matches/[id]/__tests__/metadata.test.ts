import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payload/queries", () => ({}));
vi.mock("@/lib/api-football/fixtures", () => ({ getFixtureById: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { getFixtureById } from "@/lib/api-football/fixtures";
import { ApiFootballUnavailableError } from "@/lib/api-football/client";
import { generateMetadata } from "../page";

const params = (id: string) => ({ params: Promise.resolve({ locale: "ar", id }) });

describe("match page metadata", () => {
  it("does not throw when API-Football refuses, and keeps the page out of the index", async () => {
    vi.mocked(getFixtureById).mockRejectedValueOnce(
      new ApiFootballUnavailableError('{"requests":"limit"}'),
    );
    const meta = await generateMetadata(params("1575255"));
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("still rethrows any other error", async () => {
    vi.mocked(getFixtureById).mockRejectedValueOnce(new Error("boom"));
    await expect(generateMetadata(params("1575255"))).rejects.toThrow("boom");
  });

  it("still 404s a fixture that does not exist", async () => {
    vi.mocked(getFixtureById).mockResolvedValueOnce(null);
    await expect(generateMetadata(params("1575255"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
