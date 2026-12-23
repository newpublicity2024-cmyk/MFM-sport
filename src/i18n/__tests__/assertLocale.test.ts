import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { assertLocale, isServedLocale } from "../assertLocale";

describe("assertLocale", () => {
  it("passes the served locale through", () => {
    expect(assertLocale("ar")).toBe("ar");
    expect(isServedLocale("ar")).toBe(true);
  });

  it("404s a file-like probe that landed in the [locale] segment", () => {
    expect(isServedLocale("ee70ebee23d6c25dd2508217.flv")).toBe(false);
    expect(() => assertLocale("5397e715b7c6.avi")).toThrow("NEXT_NOT_FOUND");
  });

  it("404s retired locales (middleware redirects them, but not dotted paths)", () => {
    expect(() => assertLocale("fr")).toThrow("NEXT_NOT_FOUND");
  });
});
