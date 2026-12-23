// Receives Content-Security-Policy violation reports (report-only policy, see
// src/lib/security/csp.ts) and logs one compact line each, so the allow-list
// can be checked in Vercel logs before it is enforced. Never stores anything.

const MAX_BODY_BYTES = 8 * 1024;

type LegacyReport = {
  "csp-report"?: {
    "document-uri"?: string;
    "blocked-uri"?: string;
    "effective-directive"?: string;
    "violated-directive"?: string;
  };
};

function shorten(uri: string | undefined): string {
  if (!uri) return "-";
  try {
    const u = new URL(uri);
    return `${u.origin}${u.pathname}`.slice(0, 160);
  } catch {
    return uri.slice(0, 80); // "inline", "eval", "data", …
  }
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });
  try {
    const body = JSON.parse(text) as LegacyReport | Array<{ body?: Record<string, string> }>;
    const reports = Array.isArray(body)
      ? body.map((r) => ({
          document: r.body?.documentURL,
          blocked: r.body?.blockedURL,
          directive: r.body?.effectiveDirective,
        }))
      : [
          {
            document: body["csp-report"]?.["document-uri"],
            blocked: body["csp-report"]?.["blocked-uri"],
            directive:
              body["csp-report"]?.["effective-directive"] ?? body["csp-report"]?.["violated-directive"],
          },
        ];
    for (const r of reports.slice(0, 10)) {
      console.warn(`[csp] ${r.directive ?? "-"} blocked ${shorten(r.blocked)} on ${shorten(r.document)}`);
    }
  } catch {
    return new Response(null, { status: 400 });
  }
  return new Response(null, { status: 204 });
}
