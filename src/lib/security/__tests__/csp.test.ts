import { describe, expect, it } from "vitest";
import { CSP_ENFORCED, CSP_REPORT_ONLY, REPORT_ONLY } from "../csp";

describe("CSP", () => {
  it("enforces only directives that cannot block the site's own content", () => {
    expect(CSP_ENFORCED).toBe("object-src 'none'; base-uri 'self'; frame-ancestors 'self'; upgrade-insecure-requests");
    expect(CSP_ENFORCED).not.toMatch(/script-src|frame-src|default-src/);
  });

  it("frames every embed host CLAUDE.md says a CSP must allow", () => {
    const frames = REPORT_ONLY["frame-src"];
    for (const host of [
      "https://www.facebook.com",
      "https://www.instagram.com",
      "https://www.youtube-nocookie.com",
      "https://platform.twitter.com",
    ]) {
      expect(frames).toContain(host);
    }
  });

  it("frames every host the embedFrame block allows", () => {
    const frames = REPORT_ONLY["frame-src"];
    for (const host of ["datawrapper.dwcdn.net", "www.google.com", "w.soundcloud.com", "open.spotify.com"]) {
      expect(frames).toContain(`https://${host}`);
    }
  });

  it("reports to the site's own endpoint", () => {
    expect(CSP_REPORT_ONLY).toContain("report-uri /api/csp-report");
  });
});
