import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cargarEstanteria, validarEstanteria, validarVolumen } from "./estanteria";

const FIXTURES = path.resolve(import.meta.dirname, "fixtures", "con-estanteria");
const volumenBueno = {
  volumen: 4, id: "cuarto", libro: "L", titulo: "T", subtitulo: "S", rotulo: "R", color: "#112233", sinopsis: "Una frase.",
  credito_obra: "C", borrador: false, episodios_total: 1, episodios_destacados: [{ episodio_id: "ep-1", etiqueta: "L 1–2", titulo: "X" }],
};

afterEach(() => vi.unstubAllEnvs());

describe("cargarEstanteria", () => {
  it("devuelve null sin ruta configurada", async () => {
    vi.stubEnv("AUDITE_LIBROS_RUTA", "");
    expect((await cargarEstanteria())).toBeNull();
  });

  it("devuelve null si falta el archivo", async () => {
    const vacio = mkdtempSync(path.join(os.tmpdir(), "estanteria-"));
    vi.stubEnv("AUDITE_LIBROS_RUTA", vacio);
    expect((await cargarEstanteria())).toBeNull();
    rmSync(vacio, { recursive: true, force: true });
  });

  it("devuelve null con JSON roto", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "estanteria-"));
    mkdirSync(path.join(dir, "portadas", "web"), { recursive: true });
    writeFileSync(path.join(dir, "portadas", "web", "estanteria.json"), "{ no es json");
    vi.stubEnv("AUDITE_LIBROS_RUTA", dir);
    expect((await cargarEstanteria())).toBeNull();
    rmSync(dir, { recursive: true, force: true });
  });

  it("lee el fixture de 3 volúmenes, en orden, unido al catálogo por id", async () => {
    vi.stubEnv("AUDITE_LIBROS_RUTA", FIXTURES);
    const lista = (await cargarEstanteria());
    expect(lista?.map((v) => v.volumen)).toEqual([1, 2, 3]);
    expect(lista?.map((v) => v.disponibilidad)).toEqual(["lectura", "preparandose", "borrador"]);
    expect(lista?.[0]?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["Primero 1 a 2", "Primero 3"]);
    expect(lista?.[1]?.credito_obra).not.toMatch(/[;–—]/);
  });

  it("un id fuera del catálogo queda como preparándose, y un borrador marcado en el JSON no ofrece lectura", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "estanteria-"));
    mkdirSync(path.join(dir, "portadas", "web"), { recursive: true });
    writeFileSync(path.join(dir, "portadas", "web", "estanteria.json"), JSON.stringify({ volumenes: [volumenBueno, { ...volumenBueno, volumen: 5, id: "quinto", borrador: true }] }));
    vi.stubEnv("AUDITE_LIBROS_RUTA", dir);
    expect((await cargarEstanteria())?.map((v) => v.disponibilidad)).toEqual(["preparandose", "borrador"]);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("validación", () => {
  it("acepta un volumen bien formado", async () => {
    expect(validarVolumen(volumenBueno)?.id).toBe("cuarto");
    expect(validarVolumen(volumenBueno)?.episodios_destacados[0]?.etiqueta).toBe("L 1 a 2");
  });

  it("rechaza formas inválidas", async () => {
    for (const malo of [
      null, "x", [], {},
      { ...volumenBueno, volumen: 0 },
      { ...volumenBueno, volumen: 21 },
      { ...volumenBueno, volumen: -1 },
      { ...volumenBueno, volumen: 1.5 },
      { ...volumenBueno, id: "../x" },
      { ...volumenBueno, id: "Mayusculas" },
      { ...volumenBueno, color: "rojo" },
      { ...volumenBueno, titulo: "" },
      { ...volumenBueno, borrador: "no" },
      { ...volumenBueno, episodios_total: -1 },
      { ...volumenBueno, episodios_destacados: "x" },
      { ...volumenBueno, episodios_destacados: [1, 2, 3, 4].map((n) => ({ episodio_id: `e-${n}`, etiqueta: "", titulo: "" })) },
      { ...volumenBueno, episodios_destacados: [{ episodio_id: "../e", etiqueta: "", titulo: "" }] },
    ]) {
      expect(validarVolumen(malo)).toBeNull();
    }
  });

  it("descarta lo inválido y repetido, y devuelve null si no queda nada", async () => {
    expect(validarEstanteria(null)).toBeNull();
    expect(validarEstanteria({})).toBeNull();
    expect(validarEstanteria({ volumenes: "x" })).toBeNull();
    expect(validarEstanteria({ volumenes: [] })).toBeNull();
    expect(validarEstanteria({ volumenes: [{ ...volumenBueno, volumen: 99 }] })).toBeNull();
    expect(validarEstanteria({ volumenes: Array.from({ length: 21 }, () => volumenBueno) })).toBeNull();
    expect(validarVolumen({ ...volumenBueno, volumen: 17 })?.volumen).toBe(17);
    expect(validarVolumen({ ...volumenBueno, volumen: 19 })?.volumen).toBe(19);
    expect(validarVolumen({ ...volumenBueno, volumen: 20 })?.volumen).toBe(20);
    expect(validarEstanteria({ volumenes: [{ ...volumenBueno, volumen: 17, id: "decimoseptimo" }] })?.map((v) => v.volumen)).toEqual([17]);
    const lista = validarEstanteria({ volumenes: [volumenBueno, volumenBueno, { ...volumenBueno, volumen: 2, id: "segundo" }, { basura: true }] });
    expect(lista?.map((v) => v.volumen)).toEqual([2, 4]);
  });

  it("acepta 1 a 17 y el 19 con salto en el 18, en orden, y descarta el 21 y los repetidos", () => {
    const conSalto = [19, ...Array.from({ length: 17 }, (_, i) => 17 - i)].map((n) => ({ ...volumenBueno, volumen: n, id: `vol-${n}` }));
    const ordenada = validarEstanteria({ volumenes: conSalto });
    expect(ordenada?.map((v) => v.volumen)).toEqual([...Array.from({ length: 17 }, (_, i) => i + 1), 19]);
    const extra = [{ ...volumenBueno, volumen: 21, id: "vol-21" }, { ...volumenBueno, volumen: 19, id: "vol-19-bis" }, { ...volumenBueno, volumen: 17, id: "vol-17-bis" }];
    expect(validarEstanteria({ volumenes: [...conSalto.slice(0, 17), ...extra] })?.map((v) => v.volumen)).toEqual([...Array.from({ length: 16 }, (_, i) => i + 2), 19]);
    expect(validarEstanteria({ volumenes: [...conSalto, ...extra] })).toBeNull();
  });

  it("acepta la estantería completa de 20 volúmenes, descarta el 20 repetido y rechaza una lista de 21", () => {
    const veinte = Array.from({ length: 20 }, (_, i) => ({ ...volumenBueno, volumen: 20 - i, id: `vol-${20 - i}` }));
    expect(validarEstanteria({ volumenes: veinte })?.map((v) => v.volumen)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(validarEstanteria({ volumenes: [veinte[0], { ...veinte[0], id: "vol-20-bis" }] })?.map((v) => v.id)).toEqual(["vol-20"]);
    expect(validarEstanteria({ volumenes: [...veinte, { ...volumenBueno, volumen: 21, id: "vol-21" }] })).toBeNull();
  });

  it("los episodios de los volúmenes 12, 15 y 19 salen limpios", () => {
    const ep = (episodio_id: string, etiqueta: string) => ({ episodio_id, etiqueta, titulo: "Episodio inventado" });
    const lista = validarEstanteria({
      volumenes: [
        { ...volumenBueno, volumen: 12, id: "vol-12", episodios_destacados: [ep("jn-01", "Juan 1–2"), ep("jn-03", "Juan 3")] },
        { ...volumenBueno, volumen: 15, id: "vol-15", episodios_destacados: [ep("jn-01", "Juan 1"), ep("jn-04", "Juan 4 — 5")] },
        { ...volumenBueno, volumen: 19, id: "vol-19", libro: "1 Juan, 2 Juan, 3 Juan", credito_obra: "", episodios_destacados: [ep("1jn-01", "1 Juan 1–2"), ep("2jn-01", "2 Juan"), ep("3jn-01", "3 Juan")] },
      ],
    });
    expect(lista?.map((v) => v.volumen)).toEqual([12, 15, 19]);
    const [doce, quince, diecinueve] = lista!;
    expect(doce?.episodios_destacados.map((e) => e.episodio_id)).not.toContain("jn-05");
    expect(quince?.episodios_destacados.map((e) => e.episodio_id)).not.toContain("jn-02");
    expect(doce?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["Juan 1 a 2", "Juan 3"]);
    expect(quince?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["Juan 1", "Juan 4 a 5"]);
    expect(diecinueve?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["1 Juan 1 a 2", "2 Juan", "3 Juan"]);
    expect(diecinueve?.credito_obra).toBe("");
    for (const v of lista!) expect(JSON.stringify(v), v.id).not.toMatch(/[;—–]/);
  });
});
