import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";

afterEach(() => vi.restoreAllMocks());

const req = (body: string) => new Request("https://www.mfmsport.ma/api/csp-report", { method: "POST", body });

describe("POST /api/csp-report", () => {
  it("logs one line per legacy report, without query strings", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await POST(
      req(
        JSON.stringify({
          "csp-report": {
            "document-uri": "https://www.mfmsport.ma/ar/articles/x?utm=1",
            "blocked-uri": "https://ads.example.net/tag.js?id=secret",
            "effective-directive": "script-src-elem",
          },
        }),
      ),
    );
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith(
      "[csp] script-src-elem blocked https://ads.example.net/tag.js on https://www.mfmsport.ma/ar/articles/x",
    );
  });

  it("accepts the Reporting API array shape", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await POST(
      req(JSON.stringify([{ body: { documentURL: "https://www.mfmsport.ma/ar", blockedURL: "inline", effectiveDirective: "script-src-elem" } }])),
    );
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith("[csp] script-src-elem blocked inline on https://www.mfmsport.ma/ar");
  });

  it("refuses junk and oversized bodies", async () => {
    expect((await POST(req("not json"))).status).toBe(400);
    expect((await POST(req("x".repeat(9000)))).status).toBe(413);
  });
});
