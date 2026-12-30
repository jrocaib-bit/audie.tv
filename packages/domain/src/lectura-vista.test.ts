import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { IndiceBiblia } from "./indice-biblia";
import { librosDelIndice } from "./indice-biblia";
import { diaEnMadrid, type LecturaServida, type OpcionServida, type VersiculoLectura } from "./lectura";
import {
  acotarFecha,
  bloqueoDeMisa,
  capituloPedido,
  capitulosVecinos,
  corteAntes,
  dentroDeRango,
  elegirOpcion,
  entradasDeAudio,
  estadoDeCapitulo,
  estadoDeDia,
  evangelioDelDia,
  fechaLarga,
  fechaPedida,
  lugarInicial,
  misaInicial,
  nombreDeMes,
  rotulosDelIndice,
  semanaDe,
  tiraDeDias,
  diaCorto,
  semanasDelMes,
  sumarDias,
  sumarMeses,
  textosLectura,
  versiculoQueSuena,
} from "./lectura-vista";

const indice = JSON.parse(readFileSync("content/canon/indice-capitulos.json", "utf8")) as IndiceBiblia;
const RANGO = { desde: "2026-12-27", hasta: "2027-12-31" };

const opcion = (referencia: string, extra: Partial<OpcionServida> = {}): OpcionServida => ({ clase: "principal", referencia, referenciaOriginal: referencia, audioId: referencia, estado: "texto", episodios: ["gn-01"], audio: null, ...extra });
const lectura = (id: string, tipo: LecturaServida["tipo"], opciones: OpcionServida[]): LecturaServida => ({ id, tipo, estado: opciones[0]?.estado ?? "no-disponible", opciones });
const versiculo = (cap: number, v: string, episodio = "gn-01", t?: number): VersiculoLectura => ({ ref: `Gn ${cap},${v}`, cap, v, texto: "x", episodio, ...(t == null ? {} : { t }) });

describe("fechas", () => {
  it("la semana va de lunes a domingo y cruza de año", () => {
    expect(semanaDe("2027-01-01")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(semanaDe("2026-12-27")[6]).toBe("2026-12-27");
    expect(sumarDias("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("el mes trae todos sus días una vez y en su columna", () => {
    for (let mes = "2026-12"; mes <= "2027-12"; mes = sumarMeses(mes, 1)) {
      const semanas = semanasDelMes(mes);
      expect(semanas.every((semana) => semana.length === 7)).toBe(true);
      const dias = semanas.flat().filter((dia): dia is string => dia !== null);
      expect(dias[0]).toBe(`${mes}-01`);
      expect(new Set(dias).size).toBe(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate());
      expect(semanas.every((semana) => semana.every((dia, i) => dia === null || semanaDe(dia)[i] === dia))).toBe(true);
    }
    expect(sumarMeses("2027-01", -1)).toBe("2026-12");
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
  });

  it("acota al rango y trata una fecha imposible como hoy", () => {
    expect(dentroDeRango("2027-12-31", RANGO)).toBe(true);
    expect(dentroDeRango("2028-01-01", RANGO)).toBe(false);
    expect(acotarFecha("2028-01-01", RANGO)).toBe("2027-12-31");
    expect(acotarFecha("2026-01-01", RANGO)).toBe("2026-12-27");
    for (const mala of ["2027-02-30", "ayer", "", null, undefined]) expect(fechaPedida(mala, "2026-12-27")).toBe("2026-12-27");
    expect(fechaPedida("2027-03-27", "2026-12-27")).toBe("2027-03-27");
  });

  it("escribe la fecha en los dos idiomas", () => {
    expect(fechaLarga("2026-12-28", "es")).toBe("lunes, 28 de diciembre de 2026");
    expect(fechaLarga("2027-03-28", "en")).toBe("Sunday, March 28, 2027");
    expect(nombreDeMes("2027-03", "es")).toBe("marzo de 2027");
  });

  it("el día de España coincide con el del huso Europe/Madrid, también en los cambios de hora", () => {
    const formato = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
    for (let hora = Date.UTC(2026, 11, 20); hora < Date.UTC(2028, 0, 3); hora += 1_800_000) {
      const ahora = new Date(hora);
      if (diaEnMadrid(ahora) !== formato.format(ahora)) throw new Error(ahora.toISOString());
    }
  });
});

describe("tira de días", () => {
  const rango = { desde: "2026-12-27", hasta: "2027-12-31" };
  it("es la semana de lunes a domingo dentro del rango y se desplaza en los bordes", () => {
    expect(tiraDeDias("2027-01-27", rango)).toEqual(semanaDe("2027-01-27"));
    expect(tiraDeDias("2026-12-27", rango)).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect([tiraDeDias("2027-12-31", rango)[0], tiraDeDias("2027-12-31", rango)[6]]).toEqual(["2027-12-25", "2027-12-31"]);
    expect(tiraDeDias("2028-02-01", rango)).toEqual(tiraDeDias("2027-12-31", rango));
    expect(tiraDeDias("2020-01-01", rango)).toEqual(tiraDeDias("2026-12-27", rango));
  });
  it("todos los días del rango salen en su tira, sin días de fuera", () => {
    for (let dia = rango.desde; dia <= rango.hasta; dia = sumarDias(dia, 1)) {
      const tira = tiraDeDias(dia, rango);
      expect(tira).toContain(dia);
      expect(tira[0]! >= rango.desde && tira[6]! <= rango.hasta).toBe(true);
    }
  });
  it("sin rango conocido es la semana, y un rango más corto que una semana empieza en su primer día", () => {
    expect(tiraDeDias("2026-12-27", null)).toEqual(semanaDe("2026-12-27"));
    expect(tiraDeDias("2027-03-03", { desde: "2027-03-03", hasta: "2027-03-03" })[0]).toBe("2027-03-03");
    expect([diaCorto("2026-12-27", "es"), diaCorto("2026-12-28", "en")]).toEqual(["dom", "Mon"]);
  });
});

describe("misas y lecturas", () => {
  it("abre la misa del día y deja las vísperas y la Crismal detrás", () => {
    expect(misaInicial([{ id: "vigilia", clase: "vigilia" }, { id: "noche", clase: "principal" }, { id: "dia", clase: "principal" }])?.id).toBe("dia");
    expect(misaInicial([{ id: "crismal", clase: "principal" }, { id: "cena-del-senor", clase: "principal" }])?.id).toBe("cena-del-senor");
    expect(misaInicial([])).toBeNull();
  });

  it("en la Vigilia los salmos repetidos se distinguen por su cita", () => {
    const lecturas = [
      lectura("a", "primera", [opcion("Gn 1,1–2,2")]),
      lectura("b", "salmo", [opcion("Salmo 104 (103),1-2.5-6")]),
      lectura("c", "salmo", [opcion("Ex 15,1-2.3-4")]),
      lectura("d", "evangelio", [opcion("Mc 16,1-7")]),
    ];
    expect(rotulosDelIndice(lecturas, "es")).toEqual(["1.ª lectura", "Salmo 104", "Ex 15", "Evangelio"]);
    expect(rotulosDelIndice([lecturas[1]!], "en")).toEqual(["Psalm"]);
  });

  it("elegir una opción con conjunto cambia las que van con ella", () => {
    const lecturas = [
      lectura("primera", "primera", [opcion("Eclo 3", { conjunto: 1 }), opcion("Gn 15", { conjunto: 2, clase: "alternativa" })]),
      lectura("salmo", "salmo", [opcion("Salmo 128", { conjunto: 1 }), opcion("Salmo 105", { conjunto: 2, clase: "alternativa" })]),
      lectura("evangelio", "evangelio", [opcion("Lc 2,22-40"), opcion("Lc 2,22", { clase: "breve" })]),
    ];
    expect(elegirOpcion(lecturas, {}, "salmo", 1)).toEqual({ primera: 1, salmo: 1 });
    expect(elegirOpcion(lecturas, { primera: 1, salmo: 1 }, "evangelio", 1)).toEqual({ primera: 1, salmo: 1, evangelio: 1 });
  });

  it("abre la misa, la lectura y la opción pedidas, y lo que no existe ese día se ignora", () => {
    const misa = (id: string, clase: "principal" | "vigilia") => ({ id, clase, nombre: id, color: "blanco" as const, lecturas: [lectura(`${id}.1`, "primera", [opcion("Gn 1")]), lectura(`${id}.2`, "evangelio", [opcion("Jn 1"), opcion("Jn 1 breve", { clase: "breve" })])] });
    const misas = [misa("vigilia", "vigilia"), misa("dia", "principal")];
    const habitual = { misaId: "dia", lectura: null, eleccion: {} };
    expect(lugarInicial(misas, {})).toEqual(habitual);
    expect(lugarInicial(misas, { misa: "vigilia" })).toEqual({ misaId: "vigilia", lectura: null, eleccion: {} });
    expect(lugarInicial(misas, { misa: "vigilia", lectura: "2", opcion: "2" })).toEqual({ misaId: "vigilia", lectura: 1, eleccion: { "vigilia.2": 1 } });
    expect(lugarInicial(misas, { lectura: "1" })).toEqual({ misaId: "dia", lectura: 0, eleccion: {} });
    for (const malo of [{ misa: "otra", lectura: "2" }, { lectura: "0" }, { lectura: "9" }, { lectura: "x" }, { lectura: "1.5" }, { misa: "__proto__" }, { opcion: "2" }]) expect(lugarInicial(misas, malo), JSON.stringify(malo)).toEqual(habitual);
    expect(lugarInicial(misas, { lectura: "2", opcion: "7" }).eleccion).toEqual({});
    expect(lugarInicial([], { misa: "dia", lectura: "1" })).toEqual({ misaId: "", lectura: null, eleccion: {} });
  });

  it("resume el bloqueo y la tarjeta no lleva texto", () => {
    const cerrada = (codigo: string) => ({ lecturas: [lectura("a", "evangelio", [opcion("Mc 1", { estado: "bloqueada", motivo: { codigo, texto: "" } })])] });
    expect(bloqueoDeMisa(cerrada("sin-sesion"))).toBe("sin-sesion");
    // Copia antigua de la app, de cuando las lecturas pedían suscripción.
    expect(bloqueoDeMisa(cerrada("sin-permiso"))).toBe("temporal");
    expect(bloqueoDeMisa(cerrada("no-disponible"))).toBe("temporal");
    expect(bloqueoDeMisa({ lecturas: [lectura("a", "evangelio", [opcion("Mc 1")])] })).toBeNull();
    const dia = { fecha: "2027-01-01", celebracion: { id: "x", nombre: "Santa María", rango: "solemnidad" }, color: "blanco" as const };
    expect(evangelioDelDia({ ...dia, misas: [{ id: "dia", clase: "principal", lecturas: [lectura("e", "evangelio", [opcion("Lc 2,16-21", { versiculos: [versiculo(2, "16")] })])] }] })).toEqual({ fecha: "2027-01-01", celebracion: "Santa María", color: "blanco", referencia: "Lc 2,16-21" });
    expect(evangelioDelDia({ ...dia, misas: [{ id: "dia", clase: "principal", lecturas: [lectura("e", "evangelio", [])] }] }).referencia).toBeNull();
  });
});

describe("versículos", () => {
  it("marca el cambio de capítulo y los saltos", () => {
    const lista = [versiculo(15, "1"), versiculo(15, "2"), versiculo(15, "2a"), versiculo(15, "5"), versiculo(21, "1")];
    expect(lista.map((_, i) => corteAntes(lista, i))).toEqual([null, null, null, "salto", "capitulo"]);
  });

  it("sin tiempos no hay versículo actual y con tiempos solo cuenta el episodio que suena", () => {
    const sin = { audio: null, versiculos: [versiculo(1, "1"), versiculo(1, "2")] };
    expect(versiculoQueSuena(sin, { id: "gn-01", segundo: 5 })).toBe(-1);
    const con = { audio: null, versiculos: [versiculo(1, "1", "gn-01", 10), versiculo(1, "2", "gn-01", 20), versiculo(2, "1", "gn-02", 3)] };
    expect(versiculoQueSuena(con, null)).toBe(-1);
    expect(versiculoQueSuena(con, { id: "gn-01", segundo: 5 })).toBe(-1);
    expect(versiculoQueSuena(con, { id: "gn-01", segundo: 25 })).toBe(1);
    expect(versiculoQueSuena(con, { id: "gn-02", segundo: 25 })).toBe(2);
    expect(versiculoQueSuena(con, { id: "ex-01", segundo: 25 })).toBe(-1);
  });

  it("cada episodio se escucha desde el primer versículo que lleva del pasaje, o desde el principio sin tiempos", () => {
    const pasaje = [versiculo(3, "22", "1jn-01", 310.4), versiculo(3, "23", "1jn-01", 318), versiculo(4, "1", "1jn-02", 0)];
    expect(entradasDeAudio(["1jn-01", "1jn-02"], pasaje)).toEqual([{ id: "1jn-01", segundo: 310.4 }, { id: "1jn-02", segundo: 0 }]);
    // Si solo falta el tiempo del primero, no se entra por el segundo.
    expect(entradasDeAudio(["gn-01"], [versiculo(1, "1"), versiculo(1, "2", "gn-01", 20)])).toEqual([{ id: "gn-01" }]);
    // Texto cerrado o sin cargar.
    expect(entradasDeAudio(["gn-01"], undefined)).toEqual([{ id: "gn-01" }]);
  });

  it("el audio propio de la lectura trae sus tiempos", () => {
    const texto = { versiculos: [versiculo(1, "1"), versiculo(1, "2")], audio: { id: "mc-1.1-2", tiempos: [{ indice: 0, t: 0 }, { indice: 1, t: 4 }, { indice: 9, t: 5 }] } };
    expect(versiculoQueSuena(texto, { id: "mc-1.1-2", segundo: 6 })).toBe(1);
  });
});

describe("capítulos vecinos", () => {
  it("recorre toda la Biblia hacia delante y hacia atrás sin perder ninguno", () => {
    const todos = librosDelIndice(indice).flatMap((libro) => libro.capitulos.map((item) => `${libro.id}-${item.n}`));
    const recorrido = ["gn-1"];
    let actual = { libro: "gn", capitulo: 1 };
    for (;;) {
      const { siguiente } = capitulosVecinos(indice, actual.libro, actual.capitulo, "es");
      if (!siguiente) break;
      expect(capitulosVecinos(indice, siguiente.libro, siguiente.capitulo, "es").anterior).toMatchObject(actual);
      recorrido.push(`${siguiente.libro}-${siguiente.capitulo}`);
      actual = { libro: siguiente.libro, capitulo: siguiente.capitulo };
    }
    expect(recorrido).toEqual(todos);
    expect(capitulosVecinos(indice, "gn", 1, "es").anterior).toBeNull();
    expect(capitulosVecinos(indice, "gn", 50, "es").siguiente).toEqual({ libro: "ex", capitulo: 1, nombre: "Éxodo 1" });
    expect(capitulosVecinos(indice, "no", 1, "es")).toEqual({ anterior: null, siguiente: null });
  });

  it("una dirección que no existe abre el principio del libro o Génesis 1", () => {
    expect(capituloPedido(indice, "ex", "3")).toMatchObject({ libro: { id: "ex" }, capitulo: 3 });
    expect(capituloPedido(indice, "ex", "99")).toMatchObject({ libro: { id: "ex" }, capitulo: 1 });
    expect(capituloPedido(indice, "nada", "2")).toMatchObject({ libro: { id: "gn" }, capitulo: 2 });
    expect(capituloPedido(indice, null, null)).toMatchObject({ libro: { id: "gn" }, capitulo: 1 });
  });
});

describe("respuestas de la API", () => {
  it("separa apagado, fuera de rango y fallo", () => {
    expect(estadoDeDia(404, { error: "no-encontrado" })).toEqual({ tipo: "apagado" });
    expect(estadoDeDia(404, { error: "fecha-sin-lecturas", ...RANGO })).toEqual({ tipo: "fuera-de-rango", rango: RANGO });
    for (const [estado, cuerpo] of [[404, null], [500, null], [503, { error: "no-disponible" }], [200, {}], [200, { fecha: "2027-01-01", misas: [{}] }]] as const) expect(estadoDeDia(estado, cuerpo)).toEqual({ tipo: "error" });
    expect(estadoDeCapitulo(401, { error: "sin-sesion" })).toEqual({ tipo: "sin-sesion" });
    expect(estadoDeCapitulo(403, {})).toEqual({ tipo: "sin-permiso" });
    expect(estadoDeCapitulo(404, { error: "sin-texto", motivo: { texto: "Falta" } })).toEqual({ tipo: "sin-texto", motivo: "Falta" });
    expect(estadoDeCapitulo(404, { error: "no-encontrado" })).toEqual({ tipo: "apagado" });
    expect(estadoDeCapitulo(200, { versiculos: [] })).toEqual({ tipo: "error" });
  });
});

it("los textos existen en los dos idiomas y siguen el estilo de la casa", () => {
  const plano = (idioma: string) => Object.values(textosLectura(idioma)).map((valor) => (typeof valor === "function" ? (valor as (a: string, b: string) => string)("1", "2") : valor));
  expect(plano("en")).toHaveLength(plano("es").length);
  for (const texto of [...plano("es"), ...plano("en")]) {
    expect(texto).toBeTruthy();
    expect(texto).not.toMatch(/[;—–]|\bCEE\b|LitCal|licencia/);
  }
});
