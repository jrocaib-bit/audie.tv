import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { emitirEventosReto, empezarRetoApp, marcarDiaRetoApp, sincronizarRetoApp, type RetosGuardados } from "./reto-medicion";

const RETO = "adviento-isaias";
const PASOS = [{ dia: 1, episodio: "is-01" }, { dia: 2, episodio: "is-02" }, { dia: 3, episodio: "is-03" }];
const HOY = "2026-12-05";

describe("empezarRetoApp", () => {
  it("la primera vez emite challenge_started y guarda el reto empezado", () => {
    const r = empezarRetoApp({}, RETO);
    expect(r.eventos).toEqual([{ nombre: "challenge_started", props: { reto_id: RETO } }]);
    expect(r.guardado[RETO]).toEqual({ hechos: [], fechas: [] });
  });
  it("si ya estaba empezado no vuelve a emitir", () => {
    const g = empezarRetoApp({}, RETO).guardado;
    expect(empezarRetoApp(g, RETO).eventos).toEqual([]);
  });
});

describe("marcarDiaRetoApp", () => {
  const empezado: RetosGuardados = { [RETO]: { hechos: [], fechas: [] } };
  it("marcar un día pendiente emite challenge_day_completed", () => {
    const r = marcarDiaRetoApp(empezado, RETO, PASOS[1]!, 3, HOY);
    expect(r.eventos).toEqual([{ nombre: "challenge_day_completed", props: { reto_id: RETO, dia: 2, episode_id: "is-02" } }]);
    expect(r.guardado[RETO]?.hechos).toEqual([2]);
  });
  it("desmarcar un día no emite nada", () => {
    const marcado = marcarDiaRetoApp(empezado, RETO, PASOS[1]!, 3, HOY).guardado;
    const r = marcarDiaRetoApp(marcado, RETO, PASOS[1]!, 3, HOY);
    expect(r.eventos).toEqual([]);
    expect(r.guardado[RETO]?.hechos).toEqual([]);
  });
  it("el último paso emite además challenge_completed", () => {
    const casi: RetosGuardados = { [RETO]: { hechos: [1, 2], fechas: [] } };
    expect(marcarDiaRetoApp(casi, RETO, PASOS[2]!, 3, HOY).eventos.map((e) => e.nombre)).toEqual(["challenge_day_completed", "challenge_completed"]);
  });
});

describe("sincronizarRetoApp (día hecho = episodio completado)", () => {
  const completados = (ids: string[]) => (episodio?: string) => Boolean(episodio && ids.includes(episodio));
  it("sin empezar el reto no emite ni guarda", () => {
    const r = sincronizarRetoApp({}, RETO, PASOS, completados(["is-01"]), HOY);
    expect(r.eventos).toEqual([]);
    expect(r.guardado).toEqual({});
  });
  it("emite cada día recién completado una sola vez; repetir no vuelve a emitir", () => {
    const g = empezarRetoApp({}, RETO).guardado;
    const primero = sincronizarRetoApp(g, RETO, PASOS, completados(["is-01"]), HOY);
    expect(primero.eventos.map((e) => [e.nombre, "dia" in e.props ? e.props.dia : null])).toEqual([["challenge_day_completed", 1]]);
    const repetido = sincronizarRetoApp(primero.guardado, RETO, PASOS, completados(["is-01"]), HOY);
    expect(repetido.eventos).toEqual([]);
    expect(repetido.guardado).toBe(primero.guardado);
  });
  it("un episodio que deja de constar como completado no desmarca ni emite", () => {
    const g: RetosGuardados = { [RETO]: { hechos: [1], fechas: [HOY] } };
    const r = sincronizarRetoApp(g, RETO, PASOS, completados([]), HOY);
    expect(r.eventos).toEqual([]);
    expect(r.guardado[RETO]?.hechos).toEqual([1]);
  });
  it("completar el último día emite challenge_completed", () => {
    const g: RetosGuardados = { [RETO]: { hechos: [1, 2], fechas: [] } };
    expect(sincronizarRetoApp(g, RETO, PASOS, completados(["is-01", "is-02", "is-03"]), HOY).eventos.map((e) => e.nombre)).toEqual(["challenge_day_completed", "challenge_completed"]);
  });
});

describe("emitirEventosReto", () => {
  it("llama a medir con cada evento y sus propiedades", () => {
    const medir = vi.fn();
    emitirEventosReto([{ nombre: "challenge_started", props: { reto_id: RETO } }, { nombre: "challenge_completed", props: { reto_id: RETO } }], medir);
    expect(medir.mock.calls).toEqual([["challenge_started", { reto_id: RETO }], ["challenge_completed", { reto_id: RETO }]]);
  });
});

describe("pantalla del reto", () => {
  it("usa la medición al unirse y al cambiar los días hechos", () => {
    const pantalla = readFileSync(path.resolve("apps/mobile/src/app/reto/[id].tsx"), "utf8");
    expect(pantalla).toContain("useRetoMedicion(id, pasos,");
    expect(pantalla).toMatch(/onPress=\{\(\) => \{[\s\S]*?empezarReto\(\);/);
  });
});
