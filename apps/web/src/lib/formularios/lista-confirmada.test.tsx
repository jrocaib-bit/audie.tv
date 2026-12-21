/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const medir = vi.hoisted(() => vi.fn());
const fila = vi.hoisted(() => ({ actual: null as null | { id: string; estado: string; expira: string; lista: string } }));
vi.mock("@/lib/medicion", () => ({ medir }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@supabase/supabase-js", () => {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    update: () => consulta,
    then: (ok: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
    maybeSingle: async () => ({ data: fila.actual ? { ...fila.actual, email: "x@example.com" } : null, error: null }),
  };
  return { createClient: () => ({ from: () => consulta }) };
});

import { ConfirmadoLista } from "@/components/confirmado-lista";
import { confirmarLista } from "./acciones";
import { formIdDeLista, listaDeParametro } from "./lista-confirmada";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ejemplo.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "clave");
  vi.stubEnv("CORREO_ENVIO_REAL", "false");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  medir.mockClear();
  fila.actual = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const futuro = () => new Date(Date.now() + 86_400_000).toISOString();

describe("confirmarLista devuelve la lista confirmada", () => {
  it("lanzamiento_app pendiente → { ok, lanzamiento_app }", async () => {
    fila.actual = { id: "1", estado: "pendiente", expira: futuro(), lista: "lanzamiento_app" };
    expect(await confirmarLista("token")).toEqual({ estado: "ok", lista: "lanzamiento_app" });
  });
  it("boletín ya confirmado → { ok, boletin }", async () => {
    fila.actual = { id: "2", estado: "confirmada", expira: futuro(), lista: "boletin" };
    expect(await confirmarLista("token")).toEqual({ estado: "ok", lista: "boletin" });
  });
  it("token desconocido o caducado → { caducado, null }", async () => {
    expect(await confirmarLista("token")).toEqual({ estado: "caducado", lista: null });
    fila.actual = { id: "3", estado: "pendiente", expira: "2020-01-01T00:00:00Z", lista: "boletin" };
    expect(await confirmarLista("token")).toEqual({ estado: "caducado", lista: null });
  });
});

describe("signup_confirmed con el form_id de la lista", () => {
  it("lanzamiento_app → form_id avisame_app", () => {
    render(<ConfirmadoLista lista="lanzamiento_app" />);
    expect(medir).toHaveBeenCalledWith("signup_confirmed", expect.objectContaining({ form_id: "avisame_app", cta_id: "confirmar", ubicacion: "correo" }));
  });
  it("boletin → form_id lista_correo", () => {
    render(<ConfirmadoLista lista="boletin" />);
    expect(medir).toHaveBeenCalledWith("signup_confirmed", expect.objectContaining({ form_id: "lista_correo" }));
  });
  it("solo acepta listas conocidas desde la URL", () => {
    expect(listaDeParametro("lanzamiento_app")).toBe("lanzamiento_app");
    expect(listaDeParametro("boletin")).toBe("boletin");
    expect(listaDeParametro("otra")).toBeNull();
    expect(listaDeParametro(undefined)).toBeNull();
    expect(formIdDeLista("lanzamiento_app")).toBe("avisame_app");
    expect(formIdDeLista("boletin")).toBe("lista_correo");
  });
});
