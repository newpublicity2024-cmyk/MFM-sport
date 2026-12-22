import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LivePopup } from "../LivePopup";

let live: boolean | "network-error";

async function mount() {
  render(
    <NextIntlClientProvider locale="ar" messages={{ common: { close: "إغلاق" } }}>
      <LivePopup />
    </NextIntlClientProvider>,
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function nextCheck(state: typeof live) {
  live = state;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30_000);
  });
}

const player = () => screen.queryByTitle("MFM Sport Live");
const reopen = () => screen.queryByRole("button", { name: "مشاهدة البث المباشر" });

describe("LivePopup", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (live === "network-error") throw new Error("offline");
        return { ok: true, json: async () => ({ live }) };
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows only while broadcasting and survives a network error", async () => {
    live = false;
    await mount();
    expect(player()).toBeNull();
    await nextCheck(true);
    expect(player()).toBeInTheDocument();
    expect(player()?.getAttribute("src")).not.toMatch(/autoplay/);
    await nextCheck("network-error");
    expect(player()).toBeInTheDocument();
    await nextCheck(false);
    expect(player()).toBeNull();
    expect(reopen()).toBeNull();
  });

  it("stays closed once dismissed, and can be reopened", async () => {
    live = true;
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    expect(player()).toBeNull();
    await nextCheck(true);
    expect(player()).toBeNull();
    fireEvent.click(reopen()!);
    expect(player()).toBeInTheDocument();
  });

  it("opens again for the next broadcast after being dismissed", async () => {
    live = true;
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    await nextCheck(false);
    await nextCheck(true);
    expect(player()).toBeInTheDocument();
  });
});
