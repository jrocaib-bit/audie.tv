import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { claveComentario, crearComentario, encuadreLimpio, leerOculto } from "./comentario-cuadro";

const pausa = () => new Promise((listo) => setTimeout(listo, 0));

function almacenDe(datos: Record<string, string> = {}) {
  return { datos, getItem: vi.fn(async (k: string) => datos[k] ?? null), setItem: vi.fn(async (k: string, v: string) => void (datos[k] = v)) };
}

describe("preferencia de comentario oculto", () => {
  it("sin nada guardado, o con algo que no encaja, el comentario se ve", () => {
    for (const valor of [null, "", "visible", "true", "{}"]) expect(leerOculto(valor)).toBe(false);
    expect(leerOculto("oculto")).toBe(true);
  });

  it("se recuerda al reabrir la app", async () => {
    const almacen = almacenDe();
    crearComentario(almacen, "sala").elegir(true);
    const otra = crearComentario(almacen, "sala");
    const avisar = vi.fn();
    otra.suscribir(avisar);
    await pausa();
    expect(otra.estado()).toEqual({ oculto: true, cargado: true });
    expect(avisar).toHaveBeenCalledTimes(1);
    otra.elegir(false);
    expect(almacen.datos[claveComentario("sala")]).toBe("visible");
  });

  it("La sala y el reproductor van por separado", async () => {
    const almacen = almacenDe();
    crearComentario(almacen, "sala").elegir(true);
    const reproductor = crearComentario(almacen, "reproductor");
    reproductor.suscribir(() => undefined);
    await pausa();
    expect(reproductor.estado().oculto).toBe(false);
  });

  it("si se elige antes de terminar la lectura, manda lo elegido", async () => {
    const comentario = crearComentario(almacenDe({ [claveComentario("sala")]: "visible" }), "sala");
    comentario.suscribir(() => undefined);
    comentario.elegir(true);
    await pausa();
    expect(comentario.estado().oculto).toBe(true);
  });

  it("si el almacén falla, funciona igual durante la sesión", async () => {
    const roto = { getItem: async () => Promise.reject(new Error("x")), setItem: async () => Promise.reject(new Error("x")) };
    const comentario = crearComentario(roto, "sala");
    comentario.suscribir(() => undefined);
    await pausa();
    comentario.elegir(true);
    await pausa();
    expect(comentario.estado().oculto).toBe(true);
  });
});

describe("encuadre de la obra limpia", () => {
  const pantallas = [
    { nombre: "320 px", stageW: 320, stageH: 490, cabecera: 20 },
    { nombre: "390 px", stageW: 390, stageH: 746, cabecera: 47 },
  ];
  const obras = [
    { nombre: "apaisada", ancho: 300, alto: 160 },
    { nombre: "vertical", ancho: 150, alto: 260 },
    { nombre: "cuadrada", ancho: 260, alto: 260 },
  ];
  for (const p of pantallas) {
    it.each(obras)(`en ${p.nombre} la obra $nombre se ve entera, entre la cabecera y el botón, y toca un límite`, ({ ancho, alto }) => {
      const centroY = p.stageH * 0.38;
      const arriba = p.cabecera + 66;
      const abajo = 72;
      const { scale, ty } = encuadreLimpio({ stageW: p.stageW, stageH: p.stageH, ancho, alto, centroY, arriba, abajo, lado: 12 });
      const medioAlto = (alto * scale) / 2;
      expect(ancho * scale).toBeLessThanOrEqual(p.stageW - 24 + 0.01);
      expect(centroY + ty - medioAlto).toBeGreaterThanOrEqual(arriba - 0.01);
      expect(centroY + ty + medioAlto).toBeLessThanOrEqual(p.stageH - abajo + 0.01);
      const llenaAncho = Math.abs(ancho * scale - (p.stageW - 24)) < 0.01;
      const llenaAlto = Math.abs(alto * scale - (p.stageH - arriba - abajo)) < 0.01;
      expect(llenaAncho || llenaAlto).toBe(true);
    });
  }
  it("sin medidas todavía no mueve nada", () => {
    expect(encuadreLimpio({ stageW: 0, stageH: 0, ancho: 0, alto: 0, centroY: 0, arriba: 0, abajo: 0, lado: 12 })).toEqual({ scale: 1, ty: 0 });
  });
});

describe("candado de La sala", () => {
  it("con la obra bloqueada no se oculta la invitación ni se ofrece el botón", () => {
    const sala = readFileSync(path.resolve(import.meta.dirname, "vistas/Sala.tsx"), "utf8");
    expect(sala).toContain("const limpia = comentario.oculto && !bloqueado;");
    expect(sala).toMatch(/\{!bloqueado \? \(\s*<View[^>]*>\s*<Pulsable\s*onPress=\{comentario\.alternar\}/);
  });
});
