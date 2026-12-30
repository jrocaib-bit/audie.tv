import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase/migrations/20261230140000_suscripciones_apple.sql", "utf8");

describe("migración de suscripciones de Apple", () => {
  it("conserva las concesiones manuales y no deja repetir una suscripción", () => {
    expect(sql).toMatch(/set source = 'concesion_manual', expires_at = null\s+where status = 'active' and source is null/);
    expect(sql).toMatch(/create unique index[^;]+\(original_transaction_id\)\s+where original_transaction_id is not null/);
  });
  it("el contenido de los libros exige una suscripción vigente", () => {
    expect(sql).toMatch(/s\.status = 'active'\s+and \(s\.expires_at is null or s\.expires_at > now\(\)\)\s+and s\.revoked_at is null/);
  });
  it("solo escribe la service role", () => {
    for (const rol of ["public", "anon", "authenticated"]) expect(sql).toContain(`revoke insert, update, delete on table public.subscription_status from ${rol};`);
    expect(sql).not.toMatch(/grant (insert|update|delete|all)/i);
  });
});
