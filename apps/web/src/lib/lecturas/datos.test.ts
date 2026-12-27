/** Datos de `content/lecturas` contra el texto de Torres Amat del repositorio. Las citas esperadas son de LitCal y de las fuentes de FUENTE.md. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { salmoVulgata, versiculosDeTramos, type VersiculoPanel } from "@audite/domain";
import { describe, expect, it } from "vitest";
import { esquemaCapitulos, esquemaLecturas } from "./esquema";

const contenido = path.resolve(import.meta.dirname, "../../../../../content");
const json = (ruta: string) => JSON.parse(readFileSync(path.join(contenido, ruta), "utf8")) as unknown;
const crudo = readFileSync(path.join(contenido, "lecturas/2027.json"), "utf8");
const datos = esquemaLecturas.parse(JSON.parse(crudo));
const capitulos = esquemaCapitulos.parse(json("lecturas/capitulos.json"));
const carpetaTexto = path.join(contenido, "texto/torres-amat/es");
const textos = new Map<string, VersiculoPanel[]>(
  readdirSync(carpetaTexto).filter((nombre) => nombre.endsWith(".json")).map((nombre) => [
    nombre.replace(".json", ""),
    (JSON.parse(readFileSync(path.join(carpetaTexto, nombre), "utf8")) as { versiculos: VersiculoPanel[] }).versiculos,
  ]),
);
const dia = (fecha: string) => {
  const hallado = datos.dias.find((item) => item.fecha === fecha);
  if (!hallado) throw new Error(`falta ${fecha}`);
  return hallado;
};
const misa = (fecha: string, id = "dia") => {
  const hallada = dia(fecha).misas.find((item) => item.id === id);
  if (!hallada) throw new Error(`falta ${fecha} ${id}`);
  return hallada;
};
const citas = (fecha: string, id = "dia") => misa(fecha, id).lecturas.map((item) => `${item.tipo}: ${item.opciones[0]?.referencia.es ?? item.motivo}`);
const lecturas = datos.dias.flatMap((item) => item.misas.flatMap((una) => una.lecturas));
const opciones = lecturas.flatMap((item) => item.opciones);
const texto = (referencia: string) => {
  const opcion = opciones.find((item) => item.referencia.es === referencia);
  if (!opcion?.tramos) throw new Error(`sin tramos: ${referencia}`);
  return versiculosDeTramos(opcion.tramos, textos) ?? [];
};
const domingo = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay() === 0;

describe("cobertura del calendario", () => {
  it("tiene los 5 días de 2026 y los 365 de 2027, seguidos y sin repetir", () => {
    const esperadas = Array.from({ length: 370 }, (_, i) => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10));
    expect(datos.dias.map((item) => item.fecha)).toEqual(esperadas);
    expect([datos.desde, datos.hasta]).toEqual(["2026-12-27", "2027-12-31"]);
  });

  it("cada misa trae primera lectura, salmo, aclamación y Evangelio en ese orden", () => {
    const orden = ["evangelio-procesion", "primera", "salmo", "segunda", "aclamacion", "evangelio"];
    for (const item of datos.dias) {
      for (const una of item.misas.filter((m) => m.id !== "vigilia-pascual")) {
        const tipos = una.lecturas.map((l) => l.tipo);
        expect(tipos, `${item.fecha} ${una.id}`).toEqual(orden.filter((tipo) => (tipos as string[]).includes(tipo)));
        for (const tipo of ["primera", "salmo", "aclamacion", "evangelio"]) expect(tipos as string[], `${item.fecha} ${una.id}`).toContain(tipo);
      }
      if (domingo(item.fecha)) {
        expect(item.misas[0]?.lecturas.map((l) => l.tipo), item.fecha).toContain("segunda");
      }
    }
  });

  it("los ciclos cambian el primer domingo de Adviento", () => {
    for (const item of datos.dias) {
      expect(item.cicloDominical, item.fecha).toBe(item.fecha < "2027-11-28" ? "B" : "C");
      expect(item.cicloFerial, item.fecha).toBe(item.fecha < "2027-11-28" ? "impar" : "par");
    }
  });

  it("los ids son únicos y el mismo audio siempre son los mismos versículos", () => {
    expect(new Set(lecturas.map((item) => item.id)).size).toBe(lecturas.length);
    const porAudio = new Map<string, string>();
    for (const opcion of opciones) {
      const tramos = JSON.stringify(opcion.tramos ?? opcion.motivo);
      expect(porAudio.get(opcion.audioId) ?? tramos, opcion.audioId).toBe(tramos);
      porAudio.set(opcion.audioId, tramos);
    }
  });
});

describe("España", () => {
  it("pone cada celebración en su día y con su rango", () => {
    const esperado: [string, string, string][] = [
      ["2027-01-06", "Epifanía", "solemnidad"], ["2027-05-09", "Ascensión", "solemnidad"], ["2027-05-20", "Sumo y Eterno Sacerdote", "fiesta"],
      ["2027-05-30", "Cuerpo y Sangre", "solemnidad"], ["2027-04-26", "Isidoro", "fiesta"], ["2027-07-25", "Santiago", "solemnidad"],
      ["2027-10-05", "Témporas de acción de gracias y de petición", "memoria-obligatoria"], ["2027-10-12", "Pilar", "fiesta"], ["2027-10-15", "Teresa de Jesús", "fiesta"], ["2027-04-29", "Catalina", "fiesta"], ["2027-07-23", "Brígida", "fiesta"],
      ["2027-08-09", "Teresa Benedicta", "fiesta"], ["2027-03-28", "Pascua", "solemnidad"], ["2027-12-08", "Inmaculada", "solemnidad"],
    ];
    for (const [fecha, nombre, rango] of esperado) {
      expect(dia(fecha).celebracion.es).toContain(nombre);
      expect(dia(fecha).celebracion.rango).toBe(rango);
    }
  });

  it("los cinco días propios de España llevan sus lecturas, no las de la feria ni las del calendario general", () => {
    const esperado: [string, string[]][] = [
      ["2027-04-26", ["primera: 1 Cor 2,1-10", "salmo: Salmo 119 (118),99-100.101-102.103-104", "aclamacion: Mt 5,16", "evangelio: Mt 5,13-16"]],
      ["2027-07-25", ["primera: Hch 4,33; 5,12.27-33; 12,2", "salmo: Salmo 67 (66),2-3.5.7-8", "segunda: 2 Cor 4,7-15", "aclamacion: formula-liturgica", "evangelio: Mt 20,20-28"]],
      ["2027-10-05", ["primera: Dt 8,7-18", "salmo: 1 Cr 29,10bc.11abc.11d-12a.12bcd", "segunda: 2 Cor 5,17-21", "aclamacion: Jn 10,27", "evangelio: Mt 7,7-11"]],
      ["2027-10-12", ["primera: 1 Cr 15,3-4.15-16; 16,1-2", "salmo: Salmo 27 (26),1.3.4.5", "aclamacion: Salmo 40 (39),3d.4a", "evangelio: Lc 11,27-28"]],
      ["2027-10-15", ["primera: Eclo 15,1-6", "salmo: Salmo 89 (88),2-3.6-7.8-9.16-17.18-19", "aclamacion: Eclo 39,10", "evangelio: Mt 11,25-30"]],
    ];
    for (const [fecha, lista] of esperado) {
      expect(dia(fecha).misas).toHaveLength(1);
      expect(citas(fecha), fecha).toEqual(lista);
    }
    expect(misa("2027-10-12").lecturas[0]?.opciones.map((item) => item.referencia.es)).toEqual(["1 Cr 15,3-4.15-16; 16,1-2", "Hch 1,12-14"]);
  });

  it("separa las misas de los días con varias y no añade vísperas repetidas", () => {
    const ids = (fecha: string) => dia(fecha).misas.map((item) => item.id);
    expect(ids("2027-03-25")).toEqual(["crismal", "cena-del-senor"]);
    expect(ids("2027-03-28")).toEqual(["dia", "tarde"]);
    expect(ids("2027-12-25")).toEqual(["noche", "aurora", "dia"]);
    expect(ids("2027-11-02")).toEqual(["esquema-1", "esquema-2", "esquema-3"]);
    expect(misa("2027-03-27", "vigilia-pascual").lecturas).toHaveLength(18);
    expect(misa("2027-03-21").lecturas[0]?.tipo).toBe("evangelio-procesion");
    expect(datos.dias.filter((item) => item.misas.some((m) => m.clase === "vigilia")).map((item) => item.fecha)).toEqual(["2027-05-15", "2027-06-23", "2027-06-28", "2027-08-14", "2027-12-24"]);
  });

  it("en una memoria manda la feria, salvo las lecturas propias obligatorias", () => {
    const tito = misa("2027-01-26");
    expect(tito.propias).toEqual(["primera", "salmo"]);
    expect(citas("2027-01-26")).toEqual(["primera: 2 Tim 1,1-8", "salmo: Salmo 96 (95),1-2a.2b-3.7-8a.10", "aclamacion: Cf. Mt 11,25", "evangelio: Mc 3,31-35"]);
    expect(misa("2027-09-15").propias).toContain("evangelio");
    const memorias = datos.dias.filter((item) => item.celebracion.rango === "memoria-obligatoria" && item.fecha !== "2027-10-05");
    expect(memorias.length).toBeGreaterThan(40);
    for (const item of memorias) expect(item.misas[0]?.feria, item.fecha).toBeDefined();
  });

  it("lleva los santos de España en su día y con su rango", () => {
    const otras = (fecha: string) => (dia(fecha).otrasCelebraciones ?? []).map((item) => `${item.es} (${item.rango})`);
    expect(dia("2027-01-23").celebracion).toMatchObject({ es: "San Ildefonso, obispo", rango: "memoria-obligatoria" });
    expect(otras("2027-01-23")).toEqual([]);
    // San Bonifacio cae en el Inmaculado Corazón, que ese año lo desplaza.
    expect(dia("2027-06-05").celebracion.es).toContain("Inmaculado Corazón");
    expect(otras("2027-06-05")).toEqual([]);
    expect(otras("2027-09-24")).toEqual(["Bienaventurada Virgen María de la Merced (memoria-libre)"]);
    expect(otras("2027-10-08")).toEqual(["Santa Faustina Kowalska, virgen (memoria-libre)"]);
    expect(otras("2027-11-05")).toEqual(["Santa Ángela de la Cruz Guerrero González, virgen (memoria-libre)"]);
    expect(citas("2027-10-08", "memoria-faustina-kowalska-virgin").at(-1)).toBe("evangelio: Mt 11,25-30");
    expect(citas("2027-10-09", "memoria-john-henry-newman-priest")).toEqual(["primera: Eclo 39,8-14", "salmo: Salmo 40 (39),2.4ab.7-8a.8b-9.10", "aclamacion: Mt 23,9b.10b", "evangelio: Mt 13,47-52"]);
  });

  it("la oración de Ester del 18 de febrero no se mueve por los versículos 8a a 8c", () => {
    const lista = texto("Est C,12.14-16.23-25");
    expect(lista.map((v) => `${v.cap},${v.v}`)).toEqual(["4,29", "4,31", "4,32", "4,33", "4,40", "4,41", "4,42"]);
    expect(lista[0]?.texto).toContain("la reina Ester, aterrada del peligro inminente, recurrió al Señor");
    expect(lista.at(-1)?.texto).toContain("líbranos con tu mano poderosa");
  });

  it("el Evangelio de la Vigilia es solo el de Marcos, el del ciclo B", () => {
    expect(misa("2027-03-27", "vigilia-pascual").lecturas.at(-1)?.opciones.map((item) => item.referencia.es)).toEqual(["Mc 16,1-7"]);
  });
});

describe("citas y numeración", () => {
  it("muestra de domingos, ferias y fiestas", () => {
    expect(citas("2027-01-03")).toEqual(["primera: Eclo 24,1-4.12-16", "salmo: Salmo 147,12-13.14-15.19-20", "segunda: Ef 1,3-6.15-18", "aclamacion: Cf. 1 Tim 3,16", "evangelio: Jn 1,1-18"]);
    expect(citas("2027-02-17")[0]).toBe("primera: Jon 3,1-10");
    expect(citas("2027-08-15").at(-1)).toBe("evangelio: Lc 1,39-56");
    expect(citas("2027-11-28").at(-1)).toBe("evangelio: Lc 21,25-28.34-36");
  });

  it("todo salmo con versículos lleva los dos números cuando difieren", () => {
    const salmos = opciones.filter((item) => item.referencia.es.startsWith("Salmo "));
    expect(salmos.length).toBeGreaterThan(400);
    for (const { referencia } of salmos) {
      const [, hebreo = "", vulgata] = referencia.es.match(/^Salmo (\d+)(?: \(([\d-]+)\))?/) ?? [];
      const completo = salmoVulgata(Number(hebreo));
      // Salmo 147,12-20 es también el 147 de la Vulgata: no hay segundo número que mostrar.
      if (completo === hebreo || (hebreo === "147" && !vulgata)) expect(vulgata, referencia.es).toBeUndefined();
      else expect(completo.split("-"), referencia.es).toEqual(expect.arrayContaining((vulgata ?? "ninguno").split("-")));
    }
  });

  it("todo salmo dice sus versículos", () => {
    for (const item of lecturas.filter((una) => una.tipo === "salmo").flatMap((una) => una.opciones)) expect(item.referencia.es).toMatch(/,\d/);
    expect(citas("2027-02-22")[1]).toBe("salmo: Salmo 23 (22),1b-3a.3b-4.5.6");
    expect(citas("2027-05-25", "memoria-bede-the-venerable-priest")[1]).toBe("salmo: Salmo 119 (118),9.10.11.12.13.14");
  });
});

describe("texto de Torres Amat", () => {
  it("todos los tramos existen y caen en un episodio con texto", () => {
    const conTexto = opciones.filter((item) => item.estado === "texto");
    expect(conTexto.length).toBeGreaterThan(2000);
    for (const item of conTexto) {
      const versiculos = versiculosDeTramos(item.tramos ?? [], textos);
      expect(versiculos?.length, item.referencia.es).toBeGreaterThan(0);
      expect(new Set(versiculos?.map((v) => v.episodio)), item.referencia.es).toEqual(new Set(item.episodios));
    }
  });

  it("los desplazamientos de numeración dan el pasaje correcto, no el mismo número", () => {
    expect(texto("Is 9,1-6")[0]).toMatchObject({ v: "2", texto: expect.stringContaining("El pueblo que andaba entre tinieblas") as string });
    expect(texto("Miq 5,1-4a")[0]).toMatchObject({ v: "2", texto: expect.stringContaining("Belén") as string });
    expect(texto("Gn 32,23-33").map((item) => item.v)).toEqual(["22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32"]);
    expect(texto("Eclo 3,2-6.12-14").map((item) => item.v)).toEqual(["3", "4", "5", "6", "7", "14", "15", "16", "17"]);
    expect(texto("Dn 3,25.34-43")[0]?.texto).toContain("Azarías");
    expect(texto("Dn 3,25.34-43").every((item) => item.cap === 3)).toBe(true);
    expect(texto("1 Mac 1,10-15.41-43.54-57.62-64").map((item) => item.v)).toEqual(["11", "12", "13", "14", "15", "16", "43", "44", "45", "57", "58", "59", "60", "65", "66", "67"]);
  });

  it("una cita que cruza capítulos trae los dos, enteros y en orden", () => {
    const siervo = texto("Is 52,13–53,12");
    expect(siervo.map((item) => item.ref)).toHaveLength(15);
    expect([siervo[0]?.cap, siervo.at(-1)?.cap]).toEqual([52, 53]);
    expect(texto("Mc 14,1–15,47")).toHaveLength(119);
    expect(opciones.find((item) => item.referencia.es === "Mc 14,1–15,47")?.episodios).toEqual(["mc-07", "mc-08"]);
  });

  it("Joel, Malaquías, Daniel 6 y el salmo 42 dan el pasaje de la cita", () => {
    expect(texto("Jl 2,12-18")[0]?.texto).toContain("de todo vuestro corazón");
    expect(texto("Jl 3,1-5")[0]?.texto).toContain("derramaré yo mi espíritu");
    expect(texto("Jl 4,12-21")[0]?.texto).toContain("valle de Josafat");
    expect(texto("Mal 3,1-4")[0]?.texto).toContain("envío mi ángel");
    expect(texto("Mal 3,1-4.23-24").at(-2)?.texto).toContain("Elias");
    expect(texto("Dn 6,12-28")[0]?.texto).toContain("hallaron a Daniel orando");
    expect(texto("Dn 6,12-28").at(-1)?.texto).toContain("lago de los leones");
    expect(texto("Cant 2,8-14")[0]?.texto).toContain("La voz de mi amado");
    expect(texto("Salmo 42 (41),2-3; 43 (42),3.4")[0]?.texto).toContain("sediento ciervo");
  });

  it("todas las opciones tienen texto y lo único sin citas son las aclamaciones que no son de la Biblia", () => {
    expect(opciones.filter((item) => item.estado !== "texto")).toEqual([]);
    const sinCitas = lecturas.filter((item) => item.opciones.length === 0);
    expect(sinCitas.length).toBeGreaterThan(0);
    for (const item of sinCitas) expect(item).toMatchObject({ tipo: "aclamacion", estado: "no-disponible", oculta: true });
    expect(sinCitas.filter((item) => item.motivo === "aclamacion-en-salmo").map((item) => item.id)).toEqual(["2027-03-27.vigilia-pascual.aclamacion"]);
    for (const item of sinCitas) expect(datos.motivos[item.motivo ?? ""], item.id).toBeDefined();
    expect(lecturas.filter((item) => item.oculta && item.opciones.length > 0)).toEqual([]);
  });

  it("Éxodo 40, Judit 13, Tobías 13 y Eclesiástico 39 dan el pasaje aunque cambie el número", () => {
    const exodo = texto("Ex 40,16-21.34-38");
    expect([exodo.length, exodo[0]?.v, exodo.at(-1)?.v]).toEqual([11, "14", "36"]);
    expect(exodo[0]?.texto).toContain("E hizo Moisés todo cuanto el Señor le había mandado");
    expect(exodo[6]?.texto).toContain("una nube cubrió el Tabernáculo");
    expect(texto("Jdt 13,18bcde.19")[0]?.texto).toContain("Bendita eres del Señor");
    expect(texto("Tob 13,2.3-4a.4befghn.7-8").map((item) => item.v)).toEqual(["2", "3", "4", "6", "7", "10"]);
    expect(texto("Tob 13,2.6efgh.7.8").map((item) => item.v)).toEqual(["2", "6", "7", "10"]);
    expect(texto("Tob 13,2.6efgh.7.8")[2]?.texto).toContain("en la tierra de mi cautiverio");
    expect(texto("Eclo 39,10")[0]?.texto).toContain("Las naciones pregonarán su sabiduría");
    expect(texto("Salmo 40 (39),3d.4a").at(-1)?.texto).toContain("un cántico nuevo");
  });

  it("los motivos y las notas hablan claro, sin términos técnicos", () => {
    const frases = [...Object.values(datos.motivos), ...Object.values(datos.notas), ...Object.values(capitulos.motivos), ...capitulos.libros.flatMap((libro) => Object.values(libro.notas ?? {}))].flatMap((item) => [item.es, item.en]);
    expect(frases.length).toBeGreaterThan(8);
    for (const frase of frases) expect(frase).not.toMatch(/litcal|licen[cs]|fuente|source|torres amat|mapeo|versículos de otro/i);
  });

  it("el fichero de lecturas solo lleva referencias: ninguna frase de los versículos", () => {
    expect(crudo).not.toMatch(/"(texto|versiculos)":/);
    let revisadas = 0;
    for (const versiculos of textos.values()) {
      const frase = versiculos.find((item) => item.texto.length > 60)?.texto.slice(0, 50);
      if (!frase) continue;
      revisadas += 1;
      expect(crudo.includes(frase)).toBe(false);
    }
    expect(revisadas).toBeGreaterThan(400);
  });
});

describe("capítulos", () => {
  it("se puede leer toda la Biblia: solo el salmo 10 no va aparte, porque está unido al 9", () => {
    expect(capitulos.libros.flatMap((libro) => Object.entries(libro.sinTexto ?? {}).map(([n, motivo]) => `${libro.id} ${n}: ${motivo}`))).toEqual(["sal 10: salmo-unido"]);
  });

  it("los capítulos que se numeran de otra forma lo dicen, y Ester 4 y 5 dicen de dónde sale el pasaje griego", () => {
    expect(capitulos.libros.flatMap((libro) => Object.keys(libro.notas ?? {}).map((n) => `${libro.id} ${n}`))).toEqual(["ex 40", "tob 9", "tob 10", "tob 11", ...Array.from({ length: 10 }, (_, i) => `jdt ${i + 7}`), "est 4", "est 5"]);
    expect(capitulos.libros.find((libro) => libro.id === "ex")?.notas?.["40"]?.es).toContain("no siempre coinciden");
    expect(capitulos.libros.find((libro) => libro.id === "est")?.notas?.["5"]?.es).toContain("Ester 15");
    expect(capitulos.libros.find((libro) => libro.id === "est")?.notas?.["4"]?.es).toContain("Ester 15");
  });

  it("cada capítulo con texto lista todos los episodios que llevan sus versículos", () => {
    const manifiesto = json("canon/01_canon/manifiesto.json") as { libros: { id: string; capitulos_total: number; episodios: { id: string }[] }[] };
    for (const libro of manifiesto.libros) {
      const ficha = capitulos.libros.find((item) => item.id === libro.id);
      for (let n = 1; n <= libro.capitulos_total; n += 1) {
        const reales = libro.episodios.map((item) => item.id).filter((id) => textos.get(id)?.some((v) => v.cap === n));
        const lugar = `${libro.id} ${n}`;
        if (ficha?.sinTexto?.[String(n)]) {
          expect(capitulos.motivos[ficha.sinTexto[String(n)] ?? ""], lugar).toBeDefined();
          expect(reales, lugar).toEqual([]);
        } else expect(ficha?.capitulos[String(n)], lugar).toEqual(reales);
      }
    }
  });
});
