// src/lib/db/connectionString.ts
//
// node-postgres currently treats sslmode=prefer|require|verify-ca as
// verify-full (it checks the server certificate) and warns about it on every
// cold start — "SECURITY WARNING: The SSL modes 'prefer', 'require', and
// 'verify-ca' are treated as aliases for 'verify-full'" (1,370 log lines in the
// week to 22 December 2026). The next major version gives those modes libpq's
// weaker meaning (no certificate check). Saying verify-full explicitly keeps
// today's behaviour, silences the warning and survives that upgrade.

const ALIASES = new Set(["prefer", "require", "verify-ca"]);

export function withVerifiedSsl(connectionString: string | undefined): string | undefined {
  if (!connectionString) return connectionString;
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString; // not a URL (key=value form): leave it alone
  }
  const mode = url.searchParams.get("sslmode");
  if (mode && ALIASES.has(mode)) {
    url.searchParams.set("sslmode", "verify-full");
    return url.toString();
  }
  return connectionString;
}
