/**
 * Datos de Torres Amat versionados en content/texto/torres-amat. Comprueba el esquema, la coherencia de los
 * tiempos y que la cobertura publicada coincide con los ficheros.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { estaSincronizado, FUENTE_TORRES_AMAT } from "@audite/domain";
import { fuenteTexto, leerTexto, origenTexto, rutaContenidoTexto, vaciarCacheTexto } from "./almacen";
import { validarTexto } from "./esquema";

const raiz = path.resolve(__dirname, "../../../../../content/texto/torres-amat");
const carpeta = path.join(raiz, "es");
const ficheros = readdirSync(carpeta).filter((f) => f.endsWith(".json")).sort();
const cobertura = JSON.parse(readFileSync(path.join(raiz, "cobertura.json"), "utf8")) as {
  total: number;
  texto_resaltado: number;
  texto: number;
  sin_texto: number;
  episodios: Record<string, { estado: string; versiculos: number | null; motivo?: string }>;
};

describe("texto de Torres Amat versionado", () => {
  it("cada fichero pasa el esquema, es de su episodio y declara la fuente", () => {
    expect(ficheros.length).toBeGreaterThan(300);
    for (const f of ficheros) {
      const id = f.replace(/\.json$/, "");
      const texto = validarTexto(JSON.parse(readFileSync(path.join(carpeta, f), "utf8")), id, "es");
      expect(texto, f).not.toBeNull();
      expect(texto?.fuente, f).toBe(FUENTE_TORRES_AMAT);
      expect(texto?.muestra, f).toBe(false);
      expect(texto?.credito, f).toBe("Texto: Torres Amat (dominio público). Puede no coincidir palabra por palabra con el audio");
    }
  });

  it("sin marcas «(TEXTO OMITIDO)», sin versículos repetidos y con tiempos crecientes y completos", () => {
    for (const f of ficheros) {
      const texto = validarTexto(JSON.parse(readFileSync(path.join(carpeta, f), "utf8")), f.replace(/\.json$/, ""), "es");
      const refs = new Set<string>();
      let anterior = -1;
      const conTiempo = texto!.versiculos.filter((v) => v.t != null).length;
      expect([0, texto!.versiculos.length], `${f}: o todos los versículos llevan t o ninguno`).toContain(conTiempo);
      for (const v of texto!.versiculos) {
        expect(v.texto, f).not.toMatch(/\(\s*TEXTO OMITIDO\s*\)/i);
        expect(refs.has(v.ref), `${f} ${v.ref} repetido`).toBe(false);
        refs.add(v.ref);
        if (v.t != null) {
          expect(v.t, `${f} ${v.ref}`).toBeGreaterThanOrEqual(anterior);
          anterior = v.t;
        }
      }
      if (conTiempo) expect(estaSincronizado(texto!.versiculos)).toBe(true);
    }
  });

  it("cobertura.json coincide con los ficheros", () => {
    const con = Object.entries(cobertura.episodios).filter(([, e]) => e.estado !== "sin_texto").map(([id]) => `${id}.json`).sort();
    expect(con).toEqual(ficheros);
    expect(cobertura.total).toBe(Object.keys(cobertura.episodios).length);
    expect(cobertura.texto_resaltado + cobertura.texto + cobertura.sin_texto).toBe(cobertura.total);
    for (const [id, e] of Object.entries(cobertura.episodios)) {
      if (e.estado === "sin_texto") expect(e.motivo, id).toBeTruthy();
      else {
        const texto = JSON.parse(readFileSync(path.join(carpeta, `${id}.json`), "utf8")) as { versiculos: { t?: number }[] };
        expect(texto.versiculos.length, id).toBe(e.versiculos);
        expect(texto.versiculos.every((v) => v.t != null), id).toBe(e.estado === "texto_resaltado");
      }
    }
  });
});

describe("episodios completados por numeración", () => {
  const versiculos = (id: string) => (JSON.parse(readFileSync(path.join(carpeta, `${id}.json`), "utf8")) as { versiculos: { ref: string; texto: string }[] }).versiculos;

  it.each([
    ["jl-01", 73, "1,1", "4,21"],
    ["mal-01", 55, "1,1", "3,24"],
    ["dn-04", 59, "5,1", "6,28"],
    ["cant-01", 60, "1,2", "4,16"],
    ["miq-01", 55, "1,1", "5,1"],
    ["ecl-01", 83, "1,1", "5,1"],
    ["ecl-03", 63, "9,1", "12,15"],
    ["ez-08", 58, "19,1", "20,44"],
  ])("%s está entero", (id, total, desde, hasta) => {
    const lista = versiculos(id);
    expect([lista.length, lista[0]?.ref, lista.at(-1)?.ref]).toEqual([total, desde, hasta]);
  });

  it.each([
    ["ex-18", 79, "39,1", "40,36"],
    ["1re-07", 57, "9,1", "10,29"],
    ["tob-04", 46, "9,1", "11,21"],
    ["jdt-03", 59, "7,1", "8,34"],
    ["jdt-04", 60, "9,1", "11,21"],
    ["jdt-05", 51, "12,1", "13,31"],
    ["jdt-06", 64, "14,1", "16,31"],
    ["est-03", 54, "5,1", "7,10"],
  ])("%s está entero, sin saltos y sin tiempos", (id, total, desde, hasta) => {
    const lista = versiculos(id);
    expect([lista.length, lista[0]?.ref, lista.at(-1)?.ref]).toEqual([total, desde, hasta]);
    // Los números con letra son la adición griega de Ester y tienen su propia prueba.
    const refs = lista.map((item) => item.ref).filter((ref) => !/[a-z]$/.test(ref));
    const numeros = refs.map((ref) => ref.split(",").map(Number) as [number, number]);
    numeros.slice(1).forEach(([cap, v], i) => {
      const [antesCap, antesV] = numeros[i]!;
      expect(cap === antesCap ? v === antesV + 1 : cap === antesCap + 1 && v === 1, refs[i + 1]).toBe(true);
    });
    expect(cobertura.episodios[id]).toEqual({ estado: "texto", versiculos: total, mapeo: "capitulos" });
    expect(lista.some((item) => /omitido/i.test(item.texto))).toBe(false);
  });

  it.each([
    ["est-02", "4,8", "4,9", "abc", "Y enviole a decir", "líbranos de la muerte."],
    ["est-03", "5,2", "5,3", "abcdefghijklmnop", "Al tercer día dejó Ester", "consolaban a Ester."],
  ])("%s lleva la adición griega de Ester entre %s y %s", (id, antes, despues, letras, empieza, acaba) => {
    const lista = versiculos(id);
    const refs = lista.map((item) => item.ref);
    const desde = refs.indexOf(antes);
    expect(refs.slice(desde, refs.indexOf(despues) + 1)).toEqual([antes, ...[...letras].map((letra) => `${antes}${letra}`), despues]);
    const griego = lista.slice(desde + 1, desde + 1 + letras.length);
    expect(griego[0]?.texto.startsWith(empieza)).toBe(true);
    expect(griego.at(-1)?.texto.endsWith(acaba)).toBe(true);
    // Sin los avisos que la edición intercala, sin llamadas de nota y con el nombre propio en mayúscula.
    expect(griego.some((item) => /hallé|\*|\baman\b/.test(item.texto))).toBe(false);
  });

  it.each([["miq-01", "miq-02"], ["ecl-01", "ecl-02"], ["ez-08", "ez-09"]])("%s y %s no repiten ni saltan versículos", (uno, otro) => {
    const refs = [...versiculos(uno), ...versiculos(otro)].map((item) => item.ref);
    expect(new Set(refs).size).toBe(refs.length);
    const numeros = refs.map((ref) => ref.split(",").map(Number) as [number, number]);
    numeros.slice(1).forEach(([cap, v], i) => {
      const [antesCap, antesV] = numeros[i]!;
      expect(cap === antesCap ? v === antesV + 1 : cap === antesCap + 1 && v === 1, refs[i + 1]).toBe(true);
    });
  });

  it("el salmo 42 empieza por el salmo 42 y no por el 41", () => {
    const primero = versiculos("sal-007")[0];
    expect(primero?.texto).toContain("sediento ciervo");
    expect(primero?.texto).not.toContain("Bienaventurado");
  });
});

describe("fuente configurable del texto", () => {
  const previo = { fuente: process.env.TEXTO_FUENTE, ruta: process.env.AUDITE_TEXTO_RUTA };
  afterEach(() => {
    if (previo.fuente === undefined) delete process.env.TEXTO_FUENTE;
    else process.env.TEXTO_FUENTE = previo.fuente;
    if (previo.ruta === undefined) delete process.env.AUDITE_TEXTO_RUTA;
    else process.env.AUDITE_TEXTO_RUTA = previo.ruta;
    vaciarCacheTexto();
  });

  it("por defecto es torres-amat y lee el contenido versionado", async () => {
    delete process.env.TEXTO_FUENTE;
    delete process.env.AUDITE_TEXTO_RUTA;
    expect(fuenteTexto()).toBe("torres-amat");
    expect(rutaContenidoTexto()).not.toBeNull();
    expect(origenTexto()).toBe("torres-amat");
    const id = ficheros[0]!.replace(/\.json$/, "");
    const lectura = await leerTexto("es", id);
    expect(lectura.estado).toBe("ok");
    expect((await leerTexto("es", "gn-99")).estado).toBe("sin-texto");
  });

  it("TEXTO_FUENTE=ninguna no lee nada del repositorio", async () => {
    delete process.env.AUDITE_TEXTO_RUTA;
    process.env.TEXTO_FUENTE = "ninguna";
    expect(origenTexto()).toBe("ninguno");
    expect((await leerTexto("es", ficheros[0]!.replace(/\.json$/, ""))).estado).toBe("sin-texto");
  });

  it("no sirve nada en inglés ni ids con recorrido de rutas", async () => {
    delete process.env.TEXTO_FUENTE;
    delete process.env.AUDITE_TEXTO_RUTA;
    expect((await leerTexto("en", ficheros[0]!.replace(/\.json$/, ""))).estado).toBe("sin-texto");
    expect((await leerTexto("es", "../cobertura")).estado).toBe("sin-texto");
  });
});
