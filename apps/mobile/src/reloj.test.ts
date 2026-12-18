import { describe, expect, it, vi } from "vitest";
import { crearReloj } from "./reloj";

describe("reloj de reproducción", () => {
  it("avisa solo cuando cambia el valor", () => {
    const reloj = crearReloj(0);
    const aviso = vi.fn();
    const quitar = reloj.subscribe(aviso);
    reloj.set(0);
    expect(aviso).not.toHaveBeenCalled();
    reloj.set(1.25);
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(reloj.get()).toBe(1.25);
    quitar();
    reloj.set(2);
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("un suscriptor que se quita al recibir el aviso no rompe a los demás", () => {
    const reloj = crearReloj();
    const otro = vi.fn();
    const quitar = reloj.subscribe(() => quitar());
    reloj.subscribe(otro);
    reloj.set(5);
    expect(otro).toHaveBeenCalledTimes(1);
  });
});
