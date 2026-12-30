import { describe, expect, it } from "vitest";
import { esPremium } from "./es-premium";

describe("esPremium", () => {
  it("true solo con status active", () => {
    expect(esPremium({ status: "active" })).toBe(true);
  });
  it("false por defecto", () => {
    for (const e of [undefined, null, {}, { status: null }, { status: "none" }, { status: "pending" }, { status: "inactive" }, { status: "otro" }, { status: "trialing" }, { status: "ACTIVE" }]) {
      expect(esPremium(e as { status?: string | null } | null | undefined), JSON.stringify(e)).toBe(false);
    }
  });
  it("active solo vale sin caducar y sin revocar", () => {
    const ahora = Date.parse("2026-12-30T12:00:00Z");
    const vale = (extra: Record<string, string | null>) => esPremium({ status: "active", ...extra }, ahora);
    expect(vale({ expires_at: null, revoked_at: null })).toBe(true);
    expect(vale({ expires_at: "2026-12-30T12:00:01+00:00" })).toBe(true);
    expect(vale({ expires_at: "2026-12-30T12:00:00+00:00" })).toBe(false);
    expect(vale({ expires_at: "2026-12-29T12:00:00+00:00" })).toBe(false);
    expect(vale({ expires_at: "2027-12-30T12:00:00+00:00", revoked_at: "2026-12-30T11:00:00+00:00" })).toBe(false);
    expect(vale({ expires_at: "no es una fecha" })).toBe(false);
    expect(esPremium({ status: "inactive", expires_at: "2027-12-30T12:00:00+00:00" }, ahora)).toBe(false);
  });
});
