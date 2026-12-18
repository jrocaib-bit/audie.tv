import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cambioNativoValido, cierraAlSoltar, decidirPaso, esDeslizarAbajo, faltanEnVentana, pasoEnVentana } from "./reproductor";

const grabado = () => true;

describe("pasoEnVentana", () => {
  it("pasa al vecino si está justo al lado del índice esperado", () => {
    expect(pasoEnVentana(["a", "b", "c"], 1, 1, "c")).toBe(2);
    expect(pasoEnVentana(["a", "b", "c"], 1, -1, "a")).toBe(0);
  });
  it("pide cargar si el vecino aún no está en la lista nativa o no coincide", () => {
    expect(pasoEnVentana(["a", "b"], 1, 1, "c")).toBeNull();
    expect(pasoEnVentana(["a", "b", "x"], 1, 1, "c")).toBeNull();
    expect(pasoEnVentana(["b"], 0, -1, "a")).toBeNull();
  });
});

describe("decidirPaso con llamadas seguidas", () => {
  const cola = ["is-15", "is-16", "is-17", "is-18", "is-19", "is-20"];

  /** Igual que state.tsx: tras cada paso en la ventana se actualizan al momento el índice esperado y la posición. */
  function simular(pasos: (1 | -1)[], inicio: { pos: number; ventana: string[]; indice: number }) {
    let { pos, indice } = inicio;
    const ventana = [...inicio.ventana];
    const vistos: string[] = [];
    const acciones: string[] = [];
    for (const dir of pasos) {
      const p = decidirPaso({ cola, pos, ventana, indiceEsperado: indice, cargado: true, dir, grabado });
      if (!p) {
        acciones.push("nada");
        continue;
      }
      acciones.push(p.tipo);
      if (p.tipo === "ventana") indice = p.destino;
      else {
        // Cargar rehace la ventana: [anterior, actual].
        ventana.splice(0, ventana.length, cola[p.pos - 1]!, p.id);
        indice = 1;
      }
      pos = p.pos;
      vistos.push(p.id);
    }
    return { vistos, acciones };
  }

  it("tres deslizamientos seguidos avanzan 16 → 17 → 18 → 19 sin repetir ni recargar", () => {
    const r = simular([1, 1, 1], { pos: 1, ventana: ["is-15", "is-16", "is-17", "is-18", "is-19"], indice: 1 });
    expect(r.vistos).toEqual(["is-17", "is-18", "is-19"]);
    expect(r.acciones).toEqual(["ventana", "ventana", "ventana"]);
  });

  it("si el siguiente aún no está en la lista nativa lo carga a él, nunca el actual", () => {
    const r = simular([1, 1, 1], { pos: 1, ventana: ["is-15", "is-16", "is-17", "is-18"], indice: 1 });
    expect(r.vistos).toEqual(["is-17", "is-18", "is-19"]);
    expect(r.acciones).toEqual(["ventana", "ventana", "cargar"]);
  });

  it("deslizar a la derecha va al anterior", () => {
    const r = simular([1, -1], { pos: 1, ventana: ["is-15", "is-16", "is-17"], indice: 1 });
    expect(r.vistos).toEqual(["is-17", "is-16"]);
    expect(r.acciones).toEqual(["ventana", "ventana"]);
  });

  it("con el estado viejo del nativo se repetiría el episodio: por eso se usa el índice esperado", () => {
    // Error antiguo: tras pasar a is-18 sin actualizar la posición, el «siguiente» volvía a ser is-18.
    const viejo = decidirPaso({ cola, pos: 2, ventana: ["is-15", "is-16", "is-17", "is-18", "is-19"], indiceEsperado: 3, cargado: true, dir: 1, grabado });
    expect(viejo).toEqual({ tipo: "cargar", id: "is-18", pos: 3 });
    const bueno = decidirPaso({ cola, pos: 3, ventana: ["is-15", "is-16", "is-17", "is-18", "is-19"], indiceEsperado: 3, cargado: true, dir: 1, grabado });
    expect(bueno).toEqual({ tipo: "ventana", destino: 4, id: "is-19", pos: 4 });
  });

  it("sin audio cargado siempre carga, y en los extremos no hay paso", () => {
    expect(decidirPaso({ cola, pos: 1, ventana: ["is-15", "is-16", "is-17"], indiceEsperado: 1, cargado: false, dir: 1, grabado })?.tipo).toBe("cargar");
    expect(decidirPaso({ cola, pos: 5, ventana: [], indiceEsperado: 0, cargado: true, dir: 1, grabado })).toBeNull();
    expect(decidirPaso({ cola, pos: 0, ventana: [], indiceEsperado: 0, cargado: true, dir: -1, grabado })).toBeNull();
  });
});

describe("faltanEnVentana", () => {
  it("devuelve lo que falta al final", () => {
    expect(faltanEnVentana(["a", "b"], 1, ["c", "d"])).toEqual(["c", "d"]);
    expect(faltanEnVentana(["a", "b", "c"], 1, ["c", "d"])).toEqual(["d"]);
    expect(faltanEnVentana(["a", "b", "c", "d"], 1, ["c", "d"])).toEqual([]);
  });
  it("no duplica una pista que ya se añadió mientras se resolvía otra", () => {
    // Dos ampliaciones seguidas: la segunda ya ve is-19 y solo pide is-20.
    expect(faltanEnVentana(["is-16", "is-17", "is-18", "is-19"], 2, ["is-19", "is-20"])).toEqual(["is-20"]);
  });
  it("si lo que hay detrás del actual no coincide, no añade nada", () => {
    expect(faltanEnVentana(["a", "b", "x"], 1, ["c", "d"])).toEqual([]);
  });
});

describe("cambioNativoValido", () => {
  const ventana = ["a", "b", "c", "d"];
  it("acepta un cambio de pista dentro de la ventana", () => {
    expect(cambioNativoValido({ indice: 2, pistasNativas: 4, ventana, esperado: 1 })).toBe(true);
  });
  it("acepta el cambio aunque la ventana vaya por delante tras añadir al final", () => {
    // Antes se exigía trackCount === ventana.length y el cambio se perdía.
    expect(cambioNativoValido({ indice: 2, pistasNativas: 3, ventana, esperado: 1 })).toBe(true);
  });
  it("rechaza el índice esperado, estados de antes de la carga y fuera de rango", () => {
    expect(cambioNativoValido({ indice: 1, pistasNativas: 4, ventana, esperado: 1 })).toBe(false);
    expect(cambioNativoValido({ indice: 2, pistasNativas: 6, ventana, esperado: 1 })).toBe(false);
    expect(cambioNativoValido({ indice: 3, pistasNativas: 3, ventana, esperado: 1 })).toBe(false);
    expect(cambioNativoValido({ indice: -1, pistasNativas: 4, ventana, esperado: 1 })).toBe(false);
  });
});

describe("deslizar para cerrar «Ahora»", () => {
  it("solo se queda gestos claros hacia abajo", () => {
    expect(esDeslizarAbajo(0, 20)).toBe(true);
    expect(esDeslizarAbajo(20, 20)).toBe(false);
    expect(esDeslizarAbajo(0, -20)).toBe(false);
    expect(esDeslizarAbajo(2, 8)).toBe(false);
  });
  it("cierra con recorrido o con un tirón rápido", () => {
    expect(cierraAlSoltar(90, 0)).toBe(true);
    expect(cierraAlSoltar(30, 1.2)).toBe(true);
    expect(cierraAlSoltar(30, 0.2)).toBe(false);
    expect(cierraAlSoltar(10, 2)).toBe(false);
  });
});

describe("configuración de «Ahora» en iOS", () => {
  const fuente = (rel: string) => readFileSync(path.join(__dirname, rel), "utf8");
  it("es pantalla completa sin gesto de hoja que robe la barra ni el scroll de Libros", () => {
    const linea = fuente("app/_layout.tsx").split("\n").find((l) => l.includes('name="ahora"'))!;
    expect(linea).toContain('presentation: "fullScreenModal"');
    expect(linea).toContain("gestureEnabled: false");
  });
  it("deslizar la obra a la derecha va directo al anterior, sin volver al principio", () => {
    expect(fuente("app/ahora.tsx")).toMatch(/lib\.anterior\(\{ directo: true \}\)/);
  });
  it("mantiene la etiqueta dorada del arrastre", () => {
    expect(fuente("ui/Scrubber.tsx")).toContain("export const ETIQUETA_ARRASTRE = true;");
  });
  it("el tiempo no viaja en el contexto de la biblioteca", () => {
    const estado = fuente("state.tsx");
    const tipo = estado.slice(estado.indexOf("type MobileLibrary = {"), estado.indexOf("const CLAVE_PENDIENTE"));
    expect(tipo).not.toContain("globalTime");
    expect(estado).toContain("useMemo<MobileLibrary>");
  });
});
