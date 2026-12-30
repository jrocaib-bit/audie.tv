/** Rutas de lecturas del día y de capítulo con el texto real de Torres Amat (dominio público) del repositorio. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CapituloLectura, LecturasDelDia } from "@audite/domain";

type Fallo = { status?: number } | "excepcion" | null;
/** `true`: responde con error. `lanza`: excepción al construir la consulta. `rechaza`: promesa rechazada. `cuelga`: no contesta. */
type FalloSuscripcion = boolean | "lanza" | "rechaza" | "cuelga";
const doble = vi.hoisted(() => ({ email: "ana@audite.tv", status: "none", anonima: false, fallo: null as Fallo, falloSuscripcion: false as FalloSuscripcion, llamadas: 0, consultas: 0 }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => {
        doble.llamadas += 1;
        if (doble.fallo === "excepcion") throw new Error("sin red");
        if (doble.fallo) return { data: { user: null }, error: doble.fallo };
        return { data: { user: { id: "usuario-1", email: doble.email, is_anonymous: doble.anonima } }, error: null };
      },
    },
    from: () => {
      doble.consultas += 1;
      if (doble.falloSuscripcion === "lanza") throw new Error("sin cliente");
      const maybeSingle = async () => {
        if (doble.falloSuscripcion === "rechaza") throw new Error("sin red");
        if (doble.falloSuscripcion === "cuelga") return new Promise<never>(() => {});
        // Con error, el dato no vale aunque diga active.
        return { data: { status: doble.status }, error: doble.falloSuscripcion ? { message: "caída" } : null };
      };
      return { select: () => ({ eq: () => ({ maybeSingle }) }) };
    },
    rpc: async () => ({ data: true, error: null }),
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://cdn.example/audio.mp3" }, error: null }) }) },
  }),
}));

import { GET as audioGET } from "../audio/[id]/route";
import { GET as capituloGET } from "../biblia/[libro]/[capitulo]/route";
import { GET as textoGET } from "../texto/[id]/route";
import { GET } from "./route";

const cabeceras = (token?: string) => new Headers(token ? { authorization: `Bearer ${token}` } : {});
const pedir = (query: string, token?: string) => GET(new Request(`http://audite.test/api/lecturas${query}`, { headers: cabeceras(token) }));
const pedirCapitulo = (libro: string, capitulo: string, token?: string, query = "") =>
  capituloGET(new Request(`http://audite.test/api/biblia/${libro}/${capitulo}${query}`, { headers: cabeceras(token) }), { params: Promise.resolve({ libro, capitulo }) });

/** 27-1-2027, feria: Heb 10,11-18 · Salmo 110 (109) · Mc 4,1-20. La aclamación es una fórmula y no se envía. */
const FERIA = "?fecha=2027-01-27";
const FRASE_EVANGELIO = "enseñar cerca del mar";

beforeEach(() => {
  Object.assign(doble, { email: "ana@audite.tv", status: "none", anonima: false, fallo: null, falloSuscripcion: false, llamadas: 0, consultas: 0 });
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("TEXTO_BIBLICO_ACTIVO", "1");
  vi.stubEnv("TEXTO_ACCESO", "");
  vi.stubEnv("TEXTO_FUENTE", "");
  vi.stubEnv("AUDITE_TEXTO_RUTA", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proyecto.supabase.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "clave-de-prueba");
  vi.stubEnv("AUDIO_ACCESO", "suscripcion");
  vi.stubEnv("AUDIO_GRATIS", "");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const evangelio = (dia: LecturasDelDia, misa = 0) => dia.misas[misa]?.lecturas.find((item) => item.tipo === "evangelio");
const conTexto = (dia: LecturasDelDia) => dia.misas.flatMap((m) => m.lecturas).flatMap((l) => l.opciones).filter((o) => o.versiculos);

describe("lecturas del día", () => {
  it("con acceso trae cita y versículos de cada lectura, y mira la cuenta una sola vez", async () => {
    doble.status = "active";
    const respuesta = await pedir(FERIA, "token");
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toBe("private, no-store");
    expect(respuesta.headers.get("x-robots-tag")).toBe("noindex");
    const crudo = await respuesta.text();
    expect(crudo).toContain(FRASE_EVANGELIO);
    const dia = JSON.parse(crudo) as LecturasDelDia;
    expect(dia.misas[0]?.lecturas.map((item) => item.tipo)).toEqual(["primera", "salmo", "evangelio"]);
    expect(evangelio(dia)?.opciones[0]).toMatchObject({ referencia: "Mc 4,1-20", estado: "texto", audio: null });
    expect(evangelio(dia)?.opciones[0]?.versiculos).toHaveLength(20);
    expect(dia.credito).toContain("Torres Amat");
    expect(doble.llamadas).toBe(1);
  });

  it("sin sesión da cita, celebración y motivo, y ni una palabra del texto", async () => {
    const respuesta = await pedir(FERIA);
    expect(respuesta.status).toBe(200);
    const crudo = await respuesta.text();
    expect(crudo).not.toContain(FRASE_EVANGELIO);
    expect(crudo).not.toContain('"versiculos"');
    const dia = JSON.parse(crudo) as LecturasDelDia;
    expect(dia.celebracion.nombre).toBeTruthy();
    expect(evangelio(dia)).toMatchObject({ estado: "bloqueada", opciones: [{ referencia: "Mc 4,1-20", estado: "bloqueada", motivo: { codigo: "sin-sesion" } }] });
  });

  it("en los días con más misas tampoco se escapa ningún versículo sin sesión", async () => {
    // Se compara con lo que sí recibe quien tiene acceso ese mismo día.
    let frases = 0;
    for (const fecha of ["2027-03-27", "2027-03-28", "2027-12-25", "2027-11-02", "2027-05-15", "2027-01-26"]) {
      const cerrado = await (await pedir(`?fecha=${fecha}`)).text();
      vi.stubEnv("TEXTO_ACCESO", "abierto");
      const abierto = (await (await pedir(`?fecha=${fecha}`)).json()) as LecturasDelDia;
      vi.stubEnv("TEXTO_ACCESO", "");
      const permitidos = new Set(conTexto(JSON.parse(cerrado) as LecturasDelDia).map((o) => o.audioId));
      for (const opcion of conTexto(abierto).filter((o) => !permitidos.has(o.audioId))) {
        for (const v of opcion.versiculos ?? []) {
          frases += 1;
          expect(cerrado.includes(v.texto)).toBe(false);
        }
      }
    }
    expect(frases).toBeGreaterThan(300);
  });

  it("abre solo la lectura cuyo episodio es gratis", async () => {
    vi.stubEnv("AUDIO_GRATIS", "mc-02");
    const dia = (await (await pedir(FERIA)).json()) as LecturasDelDia;
    expect(conTexto(dia).flatMap((o) => o.episodios)).toEqual(evangelio(dia)?.opciones[0]?.episodios);
    expect(dia.misas[0]?.lecturas[0]?.estado).toBe("bloqueada");
  });

  it("una lectura en dos episodios pide los dos: con uno no sale ni la mitad", async () => {
    const pasion = async () => evangelio((await (await pedir("?fecha=2027-03-21")).json()) as LecturasDelDia)?.opciones[0];
    vi.stubEnv("AUDIO_GRATIS", "mc-07");
    expect(await pasion()).toMatchObject({ episodios: ["mc-07", "mc-08"], estado: "bloqueada" });
    expect((await pasion())?.versiculos).toBeUndefined();
    vi.stubEnv("AUDIO_GRATIS", "mc-07,mc-08");
    expect((await pasion())?.versiculos).toHaveLength(119);
  });

  it("apagado responde 404 igual que /api/texto, aunque el acceso sea abierto", async () => {
    vi.stubEnv("TEXTO_BIBLICO_ACTIVO", "");
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    const referencia = await textoGET(new Request("http://audite.test/api/texto/gn-01"), { params: Promise.resolve({ id: "gn-01" }) });
    for (const respuesta of [await pedir(FERIA), await pedir("?fecha=mal"), await pedirCapitulo("gn", "1")]) {
      expect(respuesta.status).toBe(referencia.status);
      expect(respuesta.headers.get("cache-control")).toBe(referencia.headers.get("cache-control"));
      expect(await respuesta.json()).toEqual({ error: "no-encontrado" });
    }
  });

  it("fechas malas o fuera de rango no devuelven otro día", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    for (const mala of ["2027-02-30", "ayer", "2027-1-1", ""]) {
      const respuesta = await pedir(`?fecha=${mala}`);
      expect(respuesta.status, mala).toBe(400);
      expect(await respuesta.json()).toEqual({ error: "fecha-invalida" });
    }
    for (const fuera of ["2026-12-26", "2028-01-01"]) {
      const respuesta = await pedir(`?fecha=${fuera}`);
      expect(respuesta.status).toBe(404);
      expect(await respuesta.json()).toMatchObject({ error: "fecha-sin-lecturas", desde: "2026-12-27", hasta: "2027-12-31" });
    }
  });

  it("sin fecha manda el día de Madrid", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-30T23:30:00Z"));
    expect(((await (await pedir("")).json()) as LecturasDelDia).fecha).toBe("2027-07-01");
    vi.setSystemTime(new Date("2027-01-31T22:30:00Z"));
    expect(((await (await pedir("")).json()) as LecturasDelDia).fecha).toBe("2027-01-31");
  });

  it("una aclamación que no es de la Biblia no se envía, y una que sí lo es, sí", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    const tipos = (dia: LecturasDelDia) => dia.misas[0]?.lecturas.map((item) => item.tipo);
    const santiago = (await (await pedir("?fecha=2027-07-25")).json()) as LecturasDelDia;
    expect(santiago.color).toBe("rojo");
    expect(tipos(santiago)).toEqual(["primera", "salmo", "segunda", "evangelio"]);
    expect(evangelio(santiago)?.opciones[0]).toMatchObject({ referencia: "Mt 20,20-28", estado: "texto" });
    const pilar = (await (await pedir("?fecha=2027-10-12")).json()) as LecturasDelDia;
    expect(tipos(pilar)).toEqual(["primera", "salmo", "aclamacion", "evangelio"]);
  });

  it("los 370 días se sirven con texto en todas sus lecturas", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    const fechas = Array.from({ length: 370 }, (_, i) => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10));
    for (const fecha of fechas) {
      const dia = (await (await pedir(`?fecha=${fecha}`)).json()) as LecturasDelDia;
      for (const lectura of dia.misas.flatMap((item) => item.lecturas)) {
        expect(lectura.opciones.length, lectura.id).toBeGreaterThan(0);
        for (const opcion of lectura.opciones) expect(opcion.versiculos?.length, `${lectura.id} ${opcion.referencia}`).toBeGreaterThan(0);
      }
    }
  }, 60000);

  it("en inglés traduce celebración y cita, y dice que no hay texto en ese idioma", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    const dia = (await (await pedir(`${FERIA}&lang=en`)).json()) as LecturasDelDia;
    expect(evangelio(dia)?.opciones[0]).toMatchObject({ referencia: "Mark 4:1-20", estado: "sin-texto", motivo: { codigo: "idioma-sin-texto" } });
    expect(conTexto(dia)).toEqual([]);
  });
});

describe("gratis con una cuenta registrada", () => {
  const FRASE_CAPITULO = "Moisés";
  const opciones = (dia: LecturasDelDia) => dia.misas.flatMap((m) => m.lecturas).flatMap((l) => l.opciones);
  const pedirTexto = (id: string, token?: string, query = "") => textoGET(new Request(`http://audite.test/api/texto/${id}${query}`, { headers: cabeceras(token) }), { params: Promise.resolve({ id }) });
  const pedirAudio = (id: string, token?: string) => audioGET(new Request(`http://audite.test/api/audio/${id}`, { headers: cabeceras(token) }), { params: Promise.resolve({ id }) });

  it("sin suscripción se leen los 370 días enteros, con todas sus misas, alternativas y formas breves", async () => {
    let clases = new Set<string>();
    for (let i = 0; i < 370; i += 1) {
      const fecha = new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10);
      const dia = (await (await pedir(`?fecha=${fecha}`, "token")).json()) as LecturasDelDia;
      for (const opcion of opciones(dia)) {
        clases = clases.add(opcion.clase);
        expect(opcion.versiculos?.length, `${fecha} ${opcion.referencia}`).toBeGreaterThan(0);
      }
    }
    expect(clases).toEqual(new Set(["principal", "alternativa", "breve"]));
  }, 60000);

  it("da igual cómo estén AUDIO_ACCESO y TEXTO_ACCESO, y sin cuenta ninguna combinación lo abre", async () => {
    for (const audio of ["", "suscripcion", "internos", "otra-cosa"]) {
      for (const texto of ["", "como-audio", "suscripcion", "otra-cosa"]) {
        vi.stubEnv("AUDIO_ACCESO", audio);
        vi.stubEnv("TEXTO_ACCESO", texto);
        expect(await (await pedir(FERIA, "token")).text(), `${audio} ${texto}`).toContain(FRASE_EVANGELIO);
        expect(await (await pedir(FERIA)).text(), `${audio} ${texto}`).not.toContain('"versiculos"');
      }
    }
  });

  it("una cuenta anónima no cuenta como registrada, aunque tenga suscripción", async () => {
    doble.anonima = true;
    doble.status = "active";
    const crudo = await (await pedir(FERIA, "token")).text();
    expect(crudo).not.toContain('"versiculos"');
    expect(evangelio(JSON.parse(crudo) as LecturasDelDia)?.opciones[0]?.motivo?.codigo).toBe("sin-sesion");
  });

  it("un token que no vale se trata como sin sesión, y un fallo del servicio de cuentas no abre nada", async () => {
    const casos: [Fallo, string][] = [
      [{ status: 401 }, "sin-sesion"],
      [{ status: 403 }, "sin-sesion"],
      [{ status: 0 }, "no-disponible"],
      [{}, "no-disponible"],
      [{ status: 429 }, "no-disponible"],
      [{ status: 503 }, "no-disponible"],
      ["excepcion", "no-disponible"],
    ];
    for (const [fallo, codigo] of casos) {
      doble.fallo = fallo;
      const respuesta = await pedir(FERIA, "token");
      const crudo = await respuesta.text();
      expect(respuesta.headers.get("cache-control")).toBe("private, no-store");
      expect(crudo, JSON.stringify(fallo)).not.toContain('"versiculos"');
      for (const opcion of opciones(JSON.parse(crudo) as LecturasDelDia)) expect(opcion.motivo?.codigo, JSON.stringify(fallo)).toBe(codigo);
    }
    doble.fallo = null;
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(await (await pedir(FERIA, "token")).text()).not.toContain('"versiculos"');
    // Control: con la cuenta bien, sí.
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "clave-de-prueba");
    expect(await (await pedir(FERIA, "token")).text()).toContain(FRASE_EVANGELIO);
  });

  it("solo vale el token de la cabecera Authorization", async () => {
    for (const headers of [{ cookie: "sb-access-token=token" }, { authorization: "token" }, { authorization: "Basic token" }, { authorization: "Bearer " }, { "x-user-id": "usuario-1" }] as Record<string, string>[]) {
      const crudo = await (await GET(new Request(`http://audite.test/api/lecturas${FERIA}&token=token&access_token=token`, { headers }))).text();
      expect(crudo, JSON.stringify(headers)).not.toContain('"versiculos"');
    }
  });

  it("en producción, mock no abre nada", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const tipo of ["gratis", "premium"]) {
      expect(await (await pedir(`${FERIA}&mock=${tipo}`)).text()).not.toContain('"versiculos"');
      expect(await (await GET(new Request(`http://audite.test/api/lecturas${FERIA}`, { headers: { "x-texto-mock": tipo } }))).text()).not.toContain('"versiculos"');
    }
    // Control: fuera de producción el mock sí abre.
    vi.stubEnv("NODE_ENV", "test");
    expect(await (await pedir(`${FERIA}&mock=gratis`)).text()).toContain(FRASE_EVANGELIO);
  });

  it("la misma cuenta sigue sin capítulos, sin textos de episodio y sin audio de pago", async () => {
    // Marcos 4 está en la lectura del día, y ni así se abre su episodio ni su capítulo.
    expect(await (await pedir(FERIA, "token")).text()).toContain(FRASE_EVANGELIO);
    for (const respuesta of [await pedirCapitulo("ex", "3", "token"), await pedirCapitulo("mc", "4", "token"), await pedirTexto("ex-01", "token"), await pedirTexto("mc-02", "token"), await pedirAudio("ex-01", "token")]) {
      expect(respuesta.status).toBe(403);
      expect(respuesta.headers.get("cache-control")).toBe("no-store");
      const crudo = await respuesta.text();
      expect(crudo).not.toContain('"versiculos"');
      expect(crudo).toContain("sin-permiso");
    }
    // Control: con suscripción sí se abren.
    doble.status = "active";
    expect(await (await pedirCapitulo("ex", "3", "token")).text()).toContain(FRASE_CAPITULO);
    expect((await pedirTexto("ex-01", "token")).status).toBe(200);
  });

  it("los parámetros de más no cambian los pasajes, y una fecha con algo pegado se rechaza", async () => {
    const limpio = await (await pedir(FERIA, "token")).text();
    for (const extra of ["episodio=ex-01", "episodios=ex-01,ex-02", "libro=ex&capitulo=3", "ref=Ex+3", "tramos=[{\"episodio\":\"ex-01\"}]", "desde=1&hasta=99", "id=ex-01", "misa=vigilia&lectura=99", "fecha=2027-03-27", "lang=../../ex", "audioId=ex-3"]) {
      const respuesta = await pedir(`${FERIA}&${extra}`, "token");
      expect(await respuesta.text(), extra).toBe(limpio);
    }
    for (const mala of ["2027-01-27/../../ex", "2027-01-27%00", "2027-01-27%0A", "../ex-01", "ex-01", "2027-01-27,2027-01-28", "*"]) {
      const respuesta = await pedir(`?fecha=${mala}`, "token");
      expect(respuesta.status, mala).toBe(400);
      expect(await respuesta.json()).toEqual({ error: "fecha-invalida" });
    }
  });

  it("ninguna respuesta se puede guardar en una caché compartida", async () => {
    for (const [query, token] of [[FERIA, "token"], [FERIA, undefined], [`${FERIA}&lang=en`, "token"]] as const) {
      expect((await pedir(query, token)).headers.get("cache-control")).toBe("private, no-store");
    }
    for (const query of ["?fecha=mal", "?fecha=2030-01-01"]) expect((await pedir(query, "token")).headers.get("cache-control")).toBe("no-store");
  });

  it("leer gratis no dice que el audio lo sea: marca los episodios que /api/audio negaría", async () => {
    const audioDe = async (token?: string) => evangelio((await (await pedir(FERIA, token)).json()) as LecturasDelDia)?.opciones[0]?.audioCerrado;
    expect(await audioDe("token")).toEqual(["mc-02"]);
    // Con un episodio ya grabado, coincide con lo que contesta /api/audio.
    const domingo = evangelio((await (await pedir("?fecha=2026-12-27", "token")).json()) as LecturasDelDia)?.opciones[0];
    expect(domingo).toMatchObject({ estado: "texto", audioCerrado: ["lc-02"] });
    expect((await pedirAudio("lc-02", "token")).status).toBe(403);
    expect(await audioDe()).toEqual(["mc-02"]);
    doble.status = "active";
    expect(await audioDe("token")).toBeUndefined();
    // Si no se sabe si hay suscripción, no se afirma nada y el texto sigue abierto.
    doble.falloSuscripcion = true;
    expect(await audioDe("token")).toBeUndefined();
    expect(await (await pedir(FERIA, "token")).text()).toContain(FRASE_EVANGELIO);
    Object.assign(doble, { status: "none", falloSuscripcion: false });
    vi.stubEnv("AUDIO_GRATIS", "mc-02");
    expect(await audioDe("token")).toBeUndefined();
    expect(await audioDe()).toBeUndefined();
  });
});

describe("AUDIO_ACCESO=internos", () => {
  const pedirTexto = (token?: string) => textoGET(new Request("http://audite.test/api/texto/ex-01", { headers: cabeceras(token) }), { params: Promise.resolve({ id: "ex-01" }) });
  /** Texto del reproductor, capítulo en un episodio y capítulo repartido en dos. */
  const estados = async (token?: string) => [(await pedirTexto(token)).status, (await pedirCapitulo("ex", "3", token)).status, (await pedirCapitulo("gn", "31", token)).status];

  beforeEach(() => {
    vi.stubEnv("AUDIO_ACCESO", "internos");
    vi.stubEnv("AUDIO_EMAILS_PERMITIDOS", "ana@audite.tv");
  });

  it("un interno sin suscripción lee, aunque falle la lectura de la suscripción", async () => {
    expect(await estados("token")).toEqual([200, 200, 200]);
    doble.falloSuscripcion = true;
    expect(await estados("token")).toEqual([200, 200, 200]);
  });

  it("fuera de la lista se lee solo con status active", async () => {
    doble.email = "otra@audite.tv";
    for (const status of ["none", "pending", "inactive", "trialing", null]) {
      Object.assign(doble, { status });
      expect(await estados("token"), String(status)).toEqual([403, 403, 403]);
    }
    doble.status = "active";
    expect(await estados("token")).toEqual([200, 200, 200]);
    doble.falloSuscripcion = true;
    expect(await estados("token")).toEqual([403, 403, 403]);
  });

  it("active no abre nada sin token, con un token que no vale, con cuenta anónima ni con un modo desconocido", async () => {
    Object.assign(doble, { email: "otra@audite.tv", status: "active" });
    expect(await estados()).toEqual([401, 401, 401]);
    doble.fallo = { status: 401 };
    expect(await estados("token")).toEqual([401, 401, 401]);
    Object.assign(doble, { fallo: null, anonima: true });
    expect(await estados("token")).toEqual([403, 403, 403]);
    doble.anonima = false;
    for (const modo of ["", "otra-cosa"]) {
      vi.stubEnv("AUDIO_ACCESO", modo);
      expect(await estados("token"), modo).toEqual([403, 403, 403]);
    }
  });

  it("TEXTO_ACCESO=suscripcion sigue sin mirar la lista interna", async () => {
    vi.stubEnv("TEXTO_ACCESO", "suscripcion");
    expect(await estados("token")).toEqual([403, 403, 403]);
    doble.status = "active";
    expect(await estados("token")).toEqual([200, 200, 200]);
  });

  describe("indicador de audio de las lecturas de la misa", () => {
    /** 27-12-2026: su evangelio, lc-02, ya está grabado y se puede comparar con /api/audio. */
    const DOMINGO = "?fecha=2026-12-27";
    const opcion = async (token?: string) => evangelio((await (await pedir(DOMINGO, token)).json()) as LecturasDelDia)?.opciones[0];
    const audioNegado = async (token: string) => {
      const { status } = await audioGET(new Request("http://audite.test/api/audio/lc-02", { headers: cabeceras(token) }), { params: Promise.resolve({ id: "lc-02" }) });
      expect([200, 403]).toContain(status);
      return status === 403;
    };

    it("coincide con /api/audio en cualquier modo, y el texto es el mismo", async () => {
      const versiculos = (await opcion("token"))?.versiculos;
      expect(versiculos?.length).toBeGreaterThan(0);
      let cerrados = 0;
      for (const modo of ["internos", "suscripcion", "", "otra-cosa"]) {
        vi.stubEnv("AUDIO_ACCESO", modo);
        for (const email of ["ana@audite.tv", "otra@audite.tv"]) {
          for (const status of ["active", "none", "pending", "inactive", null]) {
            Object.assign(doble, { email, status });
            const servida = await opcion("token");
            const caso = `${modo} ${email} ${status}`;
            const negado = await audioNegado("token");
            if (negado) cerrados += 1;
            expect(servida?.audioCerrado, caso).toEqual(negado ? ["lc-02"] : undefined);
            expect(servida, caso).toMatchObject({ estado: "texto", versiculos });
          }
        }
      }
      // internos: 4 de la cuenta de fuera. suscripcion: 4 de cada cuenta. Sin un modo válido: todos.
      expect(cerrados).toBe(4 + 8 + 20);
    });

    it("con internos, Premium no ve el audio cerrado y a un interno no se le consulta la suscripción", async () => {
      expect((await opcion("token"))?.audioCerrado).toBeUndefined();
      expect(doble.consultas).toBe(0);
      Object.assign(doble, { email: "otra@audite.tv", status: "active" });
      expect((await opcion("token"))?.audioCerrado).toBeUndefined();
      expect(doble.consultas).toBe(1);
    });

    it("si la suscripción falla o no contesta, el texto llega igual y del audio no se afirma nada", async () => {
      Object.assign(doble, { email: "otra@audite.tv", status: "active" });
      const bien = await (await pedir(DOMINGO, "token")).text();
      expect(bien).toContain('"versiculos"');
      for (const status of ["active", "none"]) {
        for (const fallo of [true, "lanza", "rechaza", "cuelga"] as const) {
          Object.assign(doble, { status, falloSuscripcion: fallo });
          const respuesta = await pedir(DOMINGO, "token");
          expect(respuesta.status, String(fallo)).toBe(200);
          expect(await respuesta.text(), String(fallo)).toBe(bien);
        }
      }
    }, 15000);

    it("sin sesión o con cuenta anónima, ni texto ni audio, aunque haya active", async () => {
      Object.assign(doble, { email: "otra@audite.tv", status: "active" });
      const cerrada = { estado: "bloqueada", motivo: { codigo: "sin-sesion" }, audioCerrado: ["lc-02"] };
      const sinToken = await opcion();
      doble.anonima = true;
      for (const servida of [sinToken, await opcion("token")]) {
        expect(servida).toMatchObject(cerrada);
        expect(servida?.versiculos).toBeUndefined();
      }
      expect(await audioNegado("token")).toBe(true);
      expect(doble.consultas).toBe(0);
    });
  });
});

describe("capítulo", () => {
  it("con acceso trae el capítulo entero con sus tiempos", async () => {
    doble.status = "active";
    const respuesta = await pedirCapitulo("gn", "3", "token");
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("x-robots-tag")).toBe("noindex");
    const cuerpo = (await respuesta.json()) as CapituloLectura;
    expect(cuerpo).toMatchObject({ referencia: "Génesis 3", fuente: "torres-amat", episodios: ["gn-02"], sincronizado: true, audio: null });
    expect(cuerpo.versiculos.map((v) => v.v)).toEqual(Array.from({ length: 24 }, (_, i) => String(i + 1)));
    expect(cuerpo.versiculos.every((v) => v.cap === 3 && typeof v.t === "number")).toBe(true);
  });

  it("une un capítulo repartido en dos episodios y pide acceso a los dos", async () => {
    vi.stubEnv("AUDIO_GRATIS", "gn-13");
    const cerrado = await pedirCapitulo("gn", "31");
    expect(cerrado.status).toBe(401);
    expect(await cerrado.text()).not.toContain('"versiculos"');
    vi.stubEnv("AUDIO_GRATIS", "gn-13,gn-14");
    const cuerpo = (await (await pedirCapitulo("gn", "31")).json()) as CapituloLectura;
    expect(cuerpo.episodios).toEqual(["gn-13", "gn-14"]);
    expect(cuerpo.versiculos.map((v) => Number(v.v))).toEqual(Array.from({ length: cuerpo.versiculos.length }, (_, i) => i + 1));
  });

  it("sin sesión da 401 y sin suscripción 403, con la referencia y sin texto", async () => {
    for (const [token, estado, error] of [[undefined, 401, "sin-sesion"], ["token", 403, "sin-permiso"]] as const) {
      const respuesta = await pedirCapitulo("sal", "128", token);
      expect(respuesta.status).toBe(estado);
      expect(respuesta.headers.get("cache-control")).toBe("no-store");
      const crudo = await respuesta.text();
      expect(JSON.parse(crudo)).toEqual({ error, libro: { id: "sal", nombre: "Salmos" }, capitulo: 128, referencia: "Salmo 128 (127)" });
      expect(crudo).not.toContain("Bienaventurados");
    }
    // Control: con permiso sí aparece la frase buscada.
    doble.status = "active";
    expect(await (await pedirCapitulo("sal", "128", "token")).text()).toContain("Bienaventurados");
  });

  it("Éxodo 40 llega entero, y Ester 4 y 5 llevan el pasaje griego con su nota", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    const exodo = (await (await pedirCapitulo("ex", "40")).json()) as CapituloLectura;
    expect(exodo.versiculos).toHaveLength(36);
    expect(exodo.nota).toContain("números de versículo");
    expect(await (await pedirCapitulo("ex", "39")).json()).not.toHaveProperty("nota");
    const ester = (await (await pedirCapitulo("est", "5")).json()) as CapituloLectura;
    expect(ester.versiculos.map((v) => v.v)).toEqual(["1", "2", ...[..."abcdefghijklmnop"].map((letra) => `2${letra}`), ...Array.from({ length: 12 }, (_, i) => String(i + 3))]);
    expect(ester.versiculos.find((v) => v.v === "2g")?.texto).toContain("la reina se desmayó");
    expect(ester.nota).toContain("Ester 15,4-19");
    const cuatro = (await (await pedirCapitulo("est", "4")).json()) as CapituloLectura;
    expect(cuatro.versiculos.map((v) => v.v).slice(6, 13)).toEqual(["7", "8", "8a", "8b", "8c", "9", "10"]);
    expect(cuatro.nota).toContain("Ester 15,1-3");
    vi.stubEnv("TEXTO_ACCESO", "");
    expect(await (await pedirCapitulo("est", "5")).json()).not.toHaveProperty("nota");
  });

  it("sin texto da el motivo, y un capítulo que no existe es 404", async () => {
    vi.stubEnv("TEXTO_ACCESO", "abierto");
    for (const [libro, capitulo, codigo] of [["sal", "10", "salmo-unido"]] as const) {
      const respuesta = await pedirCapitulo(libro, capitulo);
      expect(respuesta.status).toBe(404);
      expect(await respuesta.json()).toMatchObject({ error: "sin-texto", motivo: { codigo } });
    }
    for (const [libro, capitulo] of [["gn", "51"], ["gn", "0"], ["gn", "01"], ["xx", "1"], ["..", "1"], ["gn", "constructor"], ["__proto__", "1"]] as const) {
      const respuesta = await pedirCapitulo(libro, capitulo);
      expect(respuesta.status, `${libro} ${capitulo}`).toBe(404);
      expect(await respuesta.json()).toEqual({ error: "no-encontrado" });
    }
  });
});
