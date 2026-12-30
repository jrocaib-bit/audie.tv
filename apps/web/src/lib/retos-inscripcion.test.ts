import { describe, expect, it } from "vitest";
import { estadoInscripcionReto } from "./retos-inscripcion";

function cliente(opciones: { userId: string | null; filas?: unknown[] | null; error?: { message: string } | null }) {
  const filtros: [string, unknown][] = [];
  const tablas: string[] = [];
  const consulta = {
    select: () => consulta,
    eq: (columna: string, valor: unknown) => {
      filtros.push([columna, valor]);
      return consulta;
    },
    limit: async () => ({ data: opciones.filas ?? null, error: opciones.error ?? null }),
  };
  const remoto = {
    auth: { getSession: async () => ({ data: { session: opciones.userId ? { user: { id: opciones.userId } } : null }, error: null }) },
    from: (tabla: string) => {
      tablas.push(tabla);
      return consulta;
    },
  };
  return { remoto: remoto as never, filtros, tablas };
}

describe("estadoInscripcionReto", () => {
  it("sin cliente o sin sesión: sin-sesion y no consulta reto_progreso", async () => {
    expect(await estadoInscripcionReto("adviento-isaias", null)).toBe("sin-sesion");
    const c = cliente({ userId: null });
    expect(await estadoInscripcionReto("adviento-isaias", c.remoto)).toBe("sin-sesion");
    expect(c.tablas).toEqual([]);
  });

  it("con sesión y sin filas: pendiente; con alguna fila suya: inscrito", async () => {
    const vacio = cliente({ userId: "u1", filas: [] });
    expect(await estadoInscripcionReto("adviento-isaias", vacio.remoto)).toBe("pendiente");
    expect(vacio.tablas).toEqual(["reto_progreso"]);
    expect(vacio.filtros).toEqual([["user_id", "u1"], ["reto_id", "adviento-isaias"]]);
    expect(await estadoInscripcionReto("adviento-isaias", cliente({ userId: "u1", filas: [{ dia: 0 }] }).remoto)).toBe("inscrito");
  });

  it("si la lectura falla se trata como pendiente (el upsert de dia 0 ignora duplicados)", async () => {
    expect(await estadoInscripcionReto("adviento-isaias", cliente({ userId: "u1", error: { message: "x" } }).remoto)).toBe("pendiente");
  });
});
