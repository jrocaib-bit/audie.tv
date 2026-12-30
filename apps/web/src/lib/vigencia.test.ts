import { beforeEach, describe, expect, it, vi } from "vitest";

const doble = vi.hoisted(() => ({ fila: null as Record<string, unknown> | null, columnas: [] as string[] }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u", email: "ana@audite.test" } }, error: null }) },
    from: () => ({ select: (c: string) => (doble.columnas.push(c), { eq: () => ({ maybeSingle: async () => ({ data: doble.fila, error: null }) }) }) }),
  }),
}));

import { GET as sala } from "@/app/api/sala/[id]/route";
import { puedeEscuchar } from "@/lib/audio-acceso";
import { resolverLector } from "@/lib/libros/acceso";
import { clienteServicio, cuentaRegistrada, usuarioDeToken } from "@/lib/sesion-servidor";
import { decidirAcceso } from "@/lib/texto/acceso";

const peticion = (ruta: string) => new Request(`http://audite.test${ruta}`, { headers: { authorization: "Bearer t" } });
const en = (ms: number) => new Date(Date.now() + ms).toISOString();

/** Lo que abre cada puerta del servidor con la fila actual. */
async function puertas() {
  const usuario = await usuarioDeToken(clienteServicio()!, "t", () => true);
  const cuenta = await cuentaRegistrada(clienteServicio()!, "t", () => true);
  return {
    audio: puedeEscuchar(usuario!, "suscripcion", ""),
    internos: puedeEscuchar(usuario!, "internos", ""),
    lecturas: typeof cuenta === "object" && cuenta.usuario?.subscriptionStatus === "active",
    texto: (await decidirAcceso(peticion("/api/texto/ex-40"), "ex-40")).permitido,
    libros: (await resolverLector(peticion("/api/libros"))).vista === "premium",
    sala: (await (await sala(peticion("/api/sala/gn-02"), { params: Promise.resolve({ id: "gn-02" }) })).json()).acceso === "premium",
  };
}

describe("la misma vigencia en todas las puertas", () => {
  beforeEach(() => {
    doble.columnas = [];
    Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://ejemplo.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s", TEXTO_ACCESO: "suscripcion" });
  });

  it.each([
    ["concesión manual", { status: "active", expires_at: null, revoked_at: null }, true],
    ["suscripción vigente", { status: "active", expires_at: en(60_000), revoked_at: null }, true],
    ["caducada sin que haya llegado el aviso", { status: "active", expires_at: en(-1000), revoked_at: null }, false],
    ["revocada", { status: "active", expires_at: en(60_000), revoked_at: en(-1000) }, false],
    ["inactiva", { status: "inactive", expires_at: en(60_000), revoked_at: null }, false],
    ["sin fila", null, false],
  ])("%s", async (_nombre, fila, abre) => {
    doble.fila = fila;
    expect(await puertas()).toEqual({ audio: abre, internos: abre, lecturas: abre, texto: abre, libros: abre, sala: abre });
    expect(new Set(doble.columnas)).toEqual(new Set(["status, expires_at, revoked_at"]));
  });
});
