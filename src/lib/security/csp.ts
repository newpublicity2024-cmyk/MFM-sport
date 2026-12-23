// src/lib/security/csp.ts
//
// Content-Security-Policy for the public site (never /admin).
//
// Two headers, on purpose:
//
// 1. An ENFORCED policy with only the directives that cannot break anything
//    the site does: no plugins, no <base> rewriting, no framing by other
//    sites, and http sub-resources upgraded to https.
//
// 2. A REPORT-ONLY policy with the full allow-list. It blocks nothing; a
//    browser that would have blocked something posts a report to
//    /api/csp-report, which logs one line. The ad slots run code pasted into
//    the CMS (Ads collection: head and slot codes), so the hosts they load
//    from cannot be known from the repository — enforcing a guessed list
//    would silently remove ads and embeds in production only (see the CSP
//    landmine in CLAUDE.md). After a week of reports with no surprises, move
//    the list into the enforced header: rename one constant.

const ENFORCED: Record<string, string[]> = {
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "frame-ancestors": ["'self'"],
  "upgrade-insecure-requests": [],
};

const GOOGLE_ADS = [
  "https://pagead2.googlesyndication.com",
  "https://*.googlesyndication.com",
  "https://*.doubleclick.net",
  "https://*.googleadservices.com",
  "https://*.adtrafficquality.google",
  "https://fundingchoicesmessages.google.com",
  "https://www.google.com",
  "https://www.gstatic.com",
];
const ANALYTICS = ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://va.vercel-scripts.com"];
const PUSH = ["https://cdn.onesignal.com", "https://*.onesignal.com"];
const SOCIAL_SCRIPTS = [
  "https://platform.twitter.com",
  "https://platform.x.com",
  "https://cdn.syndication.twimg.com",
  "https://www.instagram.com",
  "https://connect.facebook.net",
  "https://www.tiktok.com",
];
// Every host an embed can frame: social posts, video, and the embedFrame block
// allow-list (src/lib/embeds/iframeAllowlist.ts) — plus the live player.
const FRAMES = [
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://www.facebook.com",
  "https://www.instagram.com",
  "https://platform.twitter.com",
  "https://syndication.twitter.com",
  "https://x.com",
  "https://www.tiktok.com",
  "https://player.vimeo.com",
  "https://www.dailymotion.com",
  "https://w.soundcloud.com",
  "https://open.spotify.com",
  "https://datawrapper.dwcdn.net",
  "https://*.cloudflarestream.com",
  "https://iframe.videodelivery.net",
];

export const REPORT_ONLY: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'", ...GOOGLE_ADS, ...ANALYTICS, ...PUSH, ...SOCIAL_SCRIPTS, "https://www.youtube.com", "https://*.cloudflarestream.com"],
  "style-src": ["'self'", "'unsafe-inline'", "https://cdn.onesignal.com"],
  "img-src": ["'self'", "data:", "blob:", "https:"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", "https:"],
  "media-src": ["'self'", "blob:", "data:", "https:"],
  "frame-src": ["'self'", ...FRAMES, ...GOOGLE_ADS, ...PUSH],
  "worker-src": ["'self'", "blob:"],
  "manifest-src": ["'self'"],
  "form-action": ["'self'"],
  ...ENFORCED,
  "report-uri": ["/api/csp-report"],
};

export function serializeCsp(policy: Record<string, string[]>): string {
  return Object.entries(policy)
    .map(([directive, sources]) => [directive, ...sources].join(" "))
    .join("; ");
}

export const CSP_ENFORCED = serializeCsp(ENFORCED);
export const CSP_REPORT_ONLY = serializeCsp(REPORT_ONLY);
