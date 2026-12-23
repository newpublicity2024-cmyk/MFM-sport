import { describe, expect, it } from "vitest";
import { withVerifiedSsl } from "../connectionString";

describe("withVerifiedSsl", () => {
  it("spells out verify-full for the modes pg already treats as verify-full", () => {
    for (const mode of ["require", "prefer", "verify-ca"]) {
      const out = withVerifiedSsl(`postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/db?sslmode=${mode}&channel_binding=require`);
      expect(new URL(out!).searchParams.get("sslmode")).toBe("verify-full");
      expect(new URL(out!).searchParams.get("channel_binding")).toBe("require");
      expect(new URL(out!).password).toBe("p");
    }
  });

  it("leaves other strings as they are", () => {
    expect(withVerifiedSsl(undefined)).toBeUndefined();
    expect(withVerifiedSsl("postgres://u:p@localhost:5432/db")).toBe("postgres://u:p@localhost:5432/db");
    expect(withVerifiedSsl("postgres://h/db?sslmode=disable")).toBe("postgres://h/db?sslmode=disable");
    expect(withVerifiedSsl("host=localhost dbname=x")).toBe("host=localhost dbname=x");
  });
});
