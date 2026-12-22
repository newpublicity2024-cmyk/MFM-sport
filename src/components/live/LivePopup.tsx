"use client";

import { useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import { useTranslations } from "next-intl";

// Cloudflare Stream live input "MFM Sport Live". The id is public (it is in the
// embed URL); the broadcast key stays in Cloudflare and must never land here.
const STREAM_BASE =
  "https://customer-6yme87odqxep7hke.cloudflarestream.com/a585120e66de9b1fc226f0b8a4a84429";
const CHECK_EVERY_MS = 30_000;
const DISMISS_KEY = "mfm-live-dismissed";

function readDismissed() {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(value: boolean) {
  try {
    if (value) sessionStorage.setItem(DISMISS_KEY, "1");
    else sessionStorage.removeItem(DISMISS_KEY);
  } catch {
    // Storage blocked: the choice simply lasts for this page view.
  }
}

/**
 * Floating live player. Renders nothing unless the input is broadcasting.
 *
 * Mounted in the site layout, so playback survives client navigations. It never
 * autoplays: Cloudflare bills every minute delivered, and this is on every page.
 * Closing it leaves a small button to reopen; the next broadcast opens it again.
 */
export function LivePopup() {
  const t = useTranslations("common");
  const [live, setLive] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function check() {
      if (document.hidden) return;
      try {
        const res = await fetch(`${STREAM_BASE}/lifecycle`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: { live?: boolean } = await res.json();
        if (controller.signal.aborted) return;
        const isLive = data.live === true;
        if (!isLive) writeDismissed(false);
        setDismissed(isLive && readDismissed());
        setLive(isLive);
      } catch {
        // Network blip: keep the current state until the next check.
      }
    }

    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  function toggle(next: boolean) {
    writeDismissed(next);
    setDismissed(next);
  }

  if (!live) return null;

  // Bottom right: the social floater owns bottom left. Raised on mobile to
  // clear the sticky ad.
  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => toggle(false)}
        aria-label="مشاهدة البث المباشر"
        className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-bold text-white shadow-xl md:bottom-6 md:right-6"
      >
        <Play className="h-4 w-4 fill-current" aria-hidden />
        مباشر
      </button>
    );
  }

  return (
    <section
      aria-label="البث المباشر"
      className="fixed bottom-24 right-4 z-40 w-[calc(100vw-2rem)] max-w-[400px] overflow-hidden rounded-xl bg-black shadow-2xl md:bottom-6 md:right-6"
    >
      <div className="flex items-center justify-between bg-primary py-1 pe-1 ps-3 text-white">
        <span className="flex items-center gap-2 text-sm font-bold">
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden />
          مباشر
          <span dir="ltr">MFM Sport</span>
        </span>
        <button
          type="button"
          onClick={() => toggle(true)}
          aria-label={t("close")}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/20"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="relative aspect-video">
        <iframe
          src={`${STREAM_BASE}/iframe`}
          title="MFM Sport Live"
          className="absolute inset-0 h-full w-full border-0"
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    </section>
  );
}
