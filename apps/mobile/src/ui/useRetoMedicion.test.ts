import { beforeEach, describe, expect, it, vi } from "vitest";

const almacen = vi.hoisted(() => new Map<string, string>());
const medir = vi.hoisted(() => vi.fn());
const falla = vi.hoisted(() => ({ guardar: false }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => almacen.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (falla.guardar) throw new Error("lleno");
      almacen.set(k, v);
    },
  },
}));
vi.mock("../medicion", () => ({ medir }));

import { CLAVE_RETOS_APP, empezarRetoApp, sincronizarRetoApp } from "../reto-medicion";
import { actualizarRetos } from "./useRetoMedicion";

const RETO = "adviento-isaias";
const PASOS = [{ dia: 1, episodio: "is-01" }, { dia: 2, episodio: "is-02" }];
const hecho = (episodio?: string) => episodio === "is-01";

beforeEach(() => {
  almacen.clear();
  medir.mockClear();
  falla.guardar = false;
});

describe("actualizarRetos (persistencia + medición en la app)", () => {
  it("empezar emite una vez y queda guardado; volver a empezar no emite", async () => {
    await actualizarRetos((g) => empezarRetoApp(g, RETO));
    await actualizarRetos((g) => empezarRetoApp(g, RETO));
    expect(medir.mock.calls).toEqual([["challenge_started", { reto_id: RETO }]]);
    expect(JSON.parse(almacen.get(CLAVE_RETOS_APP)!)).toEqual({ [RETO]: { hechos: [], fechas: [] } });
  });

  it("un día completado se mide una vez aunque la pantalla se vuelva a sincronizar", async () => {
    await actualizarRetos((g) => empezarRetoApp(g, RETO));
    medir.mockClear();
    await Promise.all([
      actualizarRetos((g) => sincronizarRetoApp(g, RETO, PASOS, hecho, "2026-12-05")),
      actualizarRetos((g) => sincronizarRetoApp(g, RETO, PASOS, hecho, "2026-12-05")),
    ]);
    expect(medir.mock.calls).toEqual([["challenge_day_completed", { reto_id: RETO, dia: 1, episode_id: "is-01" }]]);
  });

  it("si no se puede guardar, no emite (así no se duplica al reintentar)", async () => {
    falla.guardar = true;
    await expect(actualizarRetos((g) => empezarRetoApp(g, RETO))).rejects.toThrow("lleno");
    expect(medir).not.toHaveBeenCalled();
  });
});
