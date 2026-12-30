import { describe, expect, it } from "vitest";
import { esDeslizarHorizontal } from "../reproductor";
import { salidaAlSoltar, umbralQuitar } from "./deslizar-quitar";

describe("deslizar para quitar", () => {
  it("un gesto vertical o en diagonal hacia abajo sigue siendo scroll", () => {
    expect(esDeslizarHorizontal(4, 40)).toBe(false);
    expect(esDeslizarHorizontal(30, 30)).toBe(false);
    expect(esDeslizarHorizontal(-30, 25)).toBe(false);
    expect(esDeslizarHorizontal(8, 0)).toBe(false);
    expect(esDeslizarHorizontal(-30, 5)).toBe(true);
    expect(esDeslizarHorizontal(30, -5)).toBe(true);
  });
  it.each([320, 390, 430, 1024])("a %i px el umbral pide un gesto claro y cabe en la pantalla", (ancho) => {
    const umbral = umbralQuitar(ancho);
    // Deja ver «Quitar», que ocupa 72.
    expect(umbral).toBeGreaterThanOrEqual(88);
    expect(umbral).toBeLessThanOrEqual(ancho / 3);
  });
  it("quita hacia los dos lados al pasar el umbral", () => {
    expect(salidaAlSoltar(-130, 0, 120)).toBe(-1);
    expect(salidaAlSoltar(130, 0, 120)).toBe(1);
  });
  it("antes del umbral vuelve a su sitio, salvo con un tirón rápido desde la mitad", () => {
    expect(salidaAlSoltar(-100, -0.2, 120)).toBe(0);
    expect(salidaAlSoltar(-70, -1.2, 120)).toBe(-1);
    expect(salidaAlSoltar(-30, -2, 120)).toBe(0);
    expect(salidaAlSoltar(0, 2, 120)).toBe(0);
  });
  it("si el dedo va de vuelta al soltar, no quita", () => {
    expect(salidaAlSoltar(-130, 0.8, 120)).toBe(0);
    expect(salidaAlSoltar(130, -0.8, 120)).toBe(0);
    expect(salidaAlSoltar(-70, 1.2, 120)).toBe(0);
  });
});
