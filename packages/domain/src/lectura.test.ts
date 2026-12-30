import { describe, expect, it } from "vitest";
import {
  diaEnMadrid,
  estadoTiempos,
  fechaLecturaValida,
  inicioDelPasaje,
  referenciaCapitulo,
  rutaCapitulo,
  rutaLecturas,
  salmoVulgata,
  tiemposDeManifiesto,
  versiculoEnTiempo,
  versiculosDeTramos,
} from "./lectura";
import type { VersiculoPanel } from "./texto-panel";

const v = (cap: number, numero: string, t?: number): VersiculoPanel => ({ ref: `${cap},${numero}`, cap, v: numero, texto: `inventado ${cap}.${numero}`, ...(t === undefined ? {} : { t }) });

describe("versículos de los tramos", () => {
  const textos = new Map([
    ["aa-01", [v(1, "1", 0), v(1, "2", 4), v(1, "3", 9), v(2, "1"), v(2, "2")]],
    ["aa-02", [v(2, "3"), v(2, "4a"), v(2, "4b")]],
  ]);
  const refs = (tramos: Parameters<typeof versiculosDeTramos>[0]) => versiculosDeTramos(tramos, textos)?.map((item) => item.ref) ?? null;

  it("corta por etiqueta, respeta el orden de la cita y dice de qué episodio sale cada versículo", () => {
    expect(refs([{ episodio: "aa-01", capitulo: 1, desde: "2", hasta: "3" }])).toEqual(["1,2", "1,3"]);
    expect(refs([{ episodio: "aa-01", capitulo: 1, desde: "3", hasta: "3" }, { episodio: "aa-01", capitulo: 1, desde: "1", hasta: "1" }])).toEqual(["1,3", "1,1"]);
    const cruza = versiculosDeTramos([{ episodio: "aa-01", capitulo: 2, desde: "1", hasta: "2" }, { episodio: "aa-02", capitulo: 2, desde: "3", hasta: "4b" }], textos);
    expect(cruza?.map((item) => `${item.episodio} ${item.v}`)).toEqual(["aa-01 1", "aa-01 2", "aa-02 3", "aa-02 4a", "aa-02 4b"]);
    expect(versiculosDeTramos([{ episodio: "aa-01", capitulo: 1, desde: "2", hasta: "2" }], textos)?.[0]?.t).toBe(4);
  });

  it("no entrega nada si falta un episodio, una etiqueta o el tramo va al revés", () => {
    expect(refs([])).toBeNull();
    expect(refs([{ episodio: "aa-03", capitulo: 1, desde: "1", hasta: "1" }])).toBeNull();
    expect(refs([{ episodio: "aa-01", capitulo: 1, desde: "1", hasta: "9" }])).toBeNull();
    expect(refs([{ episodio: "aa-01", capitulo: 1, desde: "3", hasta: "1" }])).toBeNull();
    // Un tramo bueno no salva a otro malo: no sale la mitad.
    expect(refs([{ episodio: "aa-01", capitulo: 1, desde: "1", hasta: "1" }, { episodio: "aa-02", capitulo: 9, desde: "1", hasta: "1" }])).toBeNull();
  });
});

describe("fechas", () => {
  it("solo acepta días que existen", () => {
    for (const buena of ["2026-12-27", "2027-02-28", "2028-02-29"]) expect(fechaLecturaValida(buena)).toBe(true);
    for (const mala of ["2027-02-30", "2027-2-3", "2027-13-01", "hoi", "", null, "2027-01-01T00:00:00Z"]) expect(fechaLecturaValida(mala)).toBe(false);
  });

  it("el día es el de España, también con el cambio de hora", () => {
    expect(diaEnMadrid(new Date("2027-06-30T23:30:00Z"))).toBe("2027-07-01");
    expect(diaEnMadrid(new Date("2027-06-30T21:59:00Z"))).toBe("2027-06-30");
    expect(diaEnMadrid(new Date("2027-01-31T22:30:00Z"))).toBe("2027-01-31");
    expect(diaEnMadrid(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });
});

describe("referencias", () => {
  it("escribe el salmo con el número de la Vulgata cuando cambia", () => {
    expect([1, 9, 10, 11, 23, 114, 115, 116, 128, 146, 147, 148].map(salmoVulgata)).toEqual(["1", "9", "9", "10", "22", "113", "113", "114-115", "127", "145", "146-147", "148"]);
    const salmos = { id: "sal", nombre: "Salmos" };
    expect(referenciaCapitulo(salmos, 128, "es")).toBe("Salmo 128 (127)");
    expect(referenciaCapitulo(salmos, 1, "es")).toBe("Salmo 1");
    expect(referenciaCapitulo(salmos, 128, "en")).toBe("Psalm 128");
    expect(referenciaCapitulo({ id: "gn", nombre: "Génesis" }, 9, "es")).toBe("Génesis 9");
  });

  it("forma las rutas de la API", () => {
    expect(rutaLecturas("2027-01-01", "es")).toBe("/api/lecturas?fecha=2027-01-01&lang=es");
    expect(rutaLecturas(null, "en")).toBe("/api/lecturas?lang=en");
    expect(rutaCapitulo("gn", 1, "es")).toBe("/api/biblia/gn/1?lang=es");
  });
});

describe("tiempos", () => {
  it("resalta el versículo solo cuando el manifiesto trae tiempos", () => {
    expect(estadoTiempos([])).toBe("sin-tiempos");
    const tiempos = tiemposDeManifiesto([{ capitulo: 1, versiculo: 1, inicio: 0, fin: 4 }, { capitulo: 1, versiculo: 2, inicio: 4, fin: 9 }, { fin: 1 }]);
    expect(estadoTiempos(tiempos)).toBe("con-tiempos");
    expect(versiculoEnTiempo(tiempos, 5)?.versiculo).toBe(2);
    expect(versiculoEnTiempo([], 5)).toBeNull();
    expect(inicioDelPasaje(tiempos, 1, 2)).toBe(4);
    expect(inicioDelPasaje(tiempos, 1, 3, 3)).toBeNull();
    expect(inicioDelPasaje(null, 1, 1)).toBeNull();
  });
});
