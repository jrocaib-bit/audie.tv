import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completarCallback, esAltaNueva, medirAltaSiNueva, type ClienteCallback, type UsuarioCallback } from "./auth-callback";

const AHORA = "2026-12-21T10:00:30Z";
const NUEVO_GOOGLE: UsuarioCallback = { id: "u-nuevo", created_at: "2026-12-21T10:00:00Z", last_sign_in_at: AHORA, email_confirmed_at: "2026-12-21T10:00:00Z", app_metadata: { provider: "google" } };
const NUEVO_MAGIC: UsuarioCallback = { id: "u-magic", created_at: "2026-12-21T09:50:00Z", last_sign_in_at: AHORA, email_confirmed_at: "2026-12-21T10:00:29Z", app_metadata: { provider: "email" } };
const RECURRENTE: UsuarioCallback = { id: "u-viejo", created_at: "2026-11-10T08:00:00Z", last_sign_in_at: AHORA, email_confirmed_at: "2026-11-10T08:00:05Z", app_metadata: { provider: "email" } };

type Sesion = { user: UsuarioCallback } | null;

function cliente(opciones: { canje?: { session: Sesion; error?: { message: string } | null }; sesion?: Sesion; errorSesion?: { message: string } | null; errorUpsert?: { message: string } | null }) {
  const upserts: unknown[] = [];
  const canjes: string[] = [];
  const remoto: ClienteCallback = {
    auth: {
      exchangeCodeForSession: async (code) => {
        canjes.push(code);
        return { data: { session: opciones.canje?.session ?? null }, error: opciones.canje?.error ?? null };
      },
      getSession: async () => ({ data: { session: opciones.sesion ?? null }, error: opciones.errorSesion ?? null }),
    },
    from: () => ({
      upsert: async (fila) => {
        upserts.push(fila);
        return { error: opciones.errorUpsert ?? null };
      },
    }),
  };
  return { remoto, upserts, canjes };
}

const opciones = (medir = vi.fn()) => ({ consentimiento: false, idioma: "es", medir });
const nombres = (medir: ReturnType<typeof vi.fn>) => medir.mock.calls.map(([n]) => n);

afterEach(() => vi.restoreAllMocks());

describe("esAltaNueva", () => {
  it("OAuth nuevo: último acceso ≈ creación de la cuenta", () => expect(esAltaNueva(NUEVO_GOOGLE)).toBe(true));
  it("magic link nuevo: la cuenta se creó al pedir el enlace, pero se confirma al abrirlo", () => expect(esAltaNueva(NUEVO_MAGIC)).toBe(true));
  it("inicio de sesión recurrente: no es alta", () => expect(esAltaNueva(RECURRENTE)).toBe(false));
  it("sin fechas: no es alta", () => expect(esAltaNueva({ id: "x" })).toBe(false));
  it("justo en el margen de 60 s deja de contar", () => {
    expect(esAltaNueva({ id: "x", created_at: "2026-12-21T10:00:00Z", last_sign_in_at: "2026-12-21T10:00:59Z" })).toBe(true);
    expect(esAltaNueva({ id: "x", created_at: "2026-12-21T10:00:00Z", last_sign_in_at: "2026-12-21T10:01:00Z" })).toBe(false);
  });
});

describe("medirAltaSiNueva", () => {
  it("alta nueva: signup_completed y signup_confirmed con su método", () => {
    const medir = vi.fn();
    expect(medirAltaSiNueva(NUEVO_GOOGLE, "es", medir)).toBe(true);
    expect(medir.mock.calls).toEqual([
      ["signup_completed", { proveedor: "google" }],
      ["signup_confirmed", { form_id: "alta_entrar", cta_id: "alta_google", ubicacion: "callback", idioma: "es", plataforma: "web", metodo: "google" }],
    ]);
  });
  it("login recurrente: no emite signup_completed ni signup_confirmed", () => {
    const medir = vi.fn();
    expect(medirAltaSiNueva(RECURRENTE, "es", medir)).toBe(false);
    expect(medir).not.toHaveBeenCalled();
  });
});

describe("completarCallback", () => {
  it("error en exchangeCodeForSession y sin sesión: no emite ni guarda preferencias", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = cliente({ canje: { session: null, error: { message: "invalid flow state" } } });
    const medir = vi.fn();
    expect(await completarCallback(c.remoto, "abc", opciones(medir))).toEqual({ sesion: false, altaNueva: false });
    expect(c.canjes).toEqual(["abc"]);
    expect(medir).not.toHaveBeenCalled();
    expect(c.upserts).toEqual([]);
  });

  it("canje sin error pero sin sesión, y getSession vacía: no emite", async () => {
    const c = cliente({ canje: { session: null } });
    const medir = vi.fn();
    expect((await completarCallback(c.remoto, "abc", opciones(medir))).sesion).toBe(false);
    expect(medir).not.toHaveBeenCalled();
  });

  it("sin code y getSession con error: no emite", async () => {
    const c = cliente({ sesion: { user: NUEVO_GOOGLE }, errorSesion: { message: "x" } });
    const medir = vi.fn();
    expect((await completarCallback(c.remoto, null, opciones(medir))).sesion).toBe(false);
    expect(medir).not.toHaveBeenCalled();
  });

  it("canje correcto de una cuenta nueva: emite las dos altas y guarda preferencias", async () => {
    const c = cliente({ canje: { session: { user: NUEVO_GOOGLE } } });
    const medir = vi.fn();
    expect(await completarCallback(c.remoto, "abc", opciones(medir))).toEqual({ sesion: true, altaNueva: true });
    expect(nombres(medir)).toEqual(["signup_completed", "signup_confirmed"]);
    expect(c.upserts).toHaveLength(1);
  });

  it("canje correcto de un login recurrente: no emite, pero sí guarda preferencias", async () => {
    const c = cliente({ canje: { session: { user: RECURRENTE } } });
    const medir = vi.fn();
    expect(await completarCallback(c.remoto, "abc", opciones(medir))).toEqual({ sesion: true, altaNueva: false });
    expect(medir).not.toHaveBeenCalled();
    expect(c.upserts).toHaveLength(1);
  });

  it("si detectSessionInUrl ya canjeó el código, el canje falla pero vale la sesión que confirma getSession", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = cliente({ canje: { session: null, error: { message: "PKCE code verifier not found in storage" } }, sesion: { user: NUEVO_MAGIC } });
    const medir = vi.fn();
    expect(await completarCallback(c.remoto, "abc", opciones(medir))).toEqual({ sesion: true, altaNueva: true });
    expect(nombres(medir)).toEqual(["signup_completed", "signup_confirmed"]);
    expect(aviso).toHaveBeenCalledWith("[auth] exchangeCodeForSession", "PKCE code verifier not found in storage");
  });

  it("si falla el upsert de email_preferencias lo registra con console.warn", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = cliente({ canje: { session: { user: RECURRENTE } }, errorUpsert: { message: "permission denied" } });
    await completarCallback(c.remoto, "abc", opciones());
    expect(aviso).toHaveBeenCalledWith("[auth] email_preferencias: no se pudo guardar la preferencia de correo", "permission denied");
  });

  it("la página /auth/callback delega en completarCallback y no mide altas por su cuenta", () => {
    const pagina = readFileSync(path.resolve("apps/web/src/app/auth/callback/page.tsx"), "utf8");
    expect(pagina).toContain("completarCallback(");
    expect(pagina).not.toMatch(/medir\(\s*"signup_/);
    expect(pagina).not.toContain("email_preferencias");
  });

  it("sin cliente de Supabase: nada", async () => {
    const medir = vi.fn();
    expect(await completarCallback(null, "abc", opciones(medir))).toEqual({ sesion: false, altaNueva: false });
    expect(medir).not.toHaveBeenCalled();
  });
});
