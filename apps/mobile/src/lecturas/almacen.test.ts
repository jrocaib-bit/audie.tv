import { describe, expect, it, vi } from "vitest";
import type { CapituloLectura, LecturasDelDia } from "@audite/domain";
import { CADUCIDAD, MAXIMO_GUARDADOS, PREFIJO, crearLecturas, type AlmacenLecturas } from "./almacen";

// Texto inventado. Nunca un pasaje real.
const versiculo = (texto: string) => ({ ref: "1,1", cap: 1, v: "1", texto, episodio: "mc-01" });
function dia(fecha: string, op: { texto?: string; bloqueo?: string } = {}): LecturasDelDia {
  const opcion = { clase: "principal", referencia: "Mc 1,1", referenciaOriginal: "", audioId: "mc", episodios: ["mc-01"], audio: null, ...(op.bloqueo ? { estado: "bloqueada", motivo: { codigo: op.bloqueo, texto: "" } } : { estado: "texto", versiculos: [versiculo(op.texto ?? "Frase inventada")] }) };
  return { fecha, desde: "2026-12-27", hasta: "2027-12-31", idioma: "es", celebracion: { id: "x", nombre: "Feria", rango: "feria" }, otrasCelebraciones: [], color: "verde", tiempo: "ordinario", semana: 1, cicloDominical: "B", cicloFerial: "impar", notas: [], credito: null, misas: [{ id: "dia", nombre: "Misa", clase: "principal", color: "verde", lecturas: [{ id: "e", tipo: "evangelio", estado: "texto", opciones: [opcion] }] }] } as unknown as LecturasDelDia;
}
const capitulo = { libro: { id: "gn", nombre: "Génesis" }, capitulo: 1, referencia: "Génesis 1", idioma: "es", fuente: "x", credito: "x", muestra: true, episodios: ["gn-01"], sincronizado: false, versiculos: [versiculo("Capítulo inventado")], audio: null } as CapituloLectura;

function disco(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  const almacen: AlmacenLecturas = {
    getItem: async (k) => datos.get(k) ?? null,
    setItem: async (k, v) => void datos.set(k, v),
    getAllKeys: async () => [...datos.keys()],
    multiRemove: async (claves) => claves.forEach((k) => datos.delete(k)),
  };
  return { datos, almacen, textos: () => [...datos.entries()].filter(([k]) => k.startsWith(`${PREFIJO}dato.`)).map(([, v]) => v).join("\n") };
}

type Respuesta = [number, unknown] | "sin-red";
function montar(d = disco()) {
  const red = { responder: (ruta: string): Respuesta | Promise<Respuesta> => [200, dia(/fecha=([\d-]+)/.exec(ruta)?.[1] ?? "2027-01-01")], token: null as string | null, reloj: Date.UTC(2027, 0, 1) };
  const pedir = vi.fn(async (url: string, _init?: RequestInit) => {
    const r = await red.responder(url);
    if (r === "sin-red") throw new TypeError("Network request failed");
    return new Response(JSON.stringify(r[1]), { status: r[0] });
  });
  const crear = () => crearLecturas({ almacen: d.almacen, base: "http://x/", token: async () => red.token, pedir: pedir as unknown as typeof fetch, ahora: () => red.reloj });
  return { d, red, pedir, crear, app: crear() };
}
const conSesion = async () => true;
const sinSesion = async () => false;
const F = "2027-01-01";

describe("sin conexión", () => {
  it("guarda lo leído y sin red lo enseña con un aviso, también tras reabrir la app", async () => {
    const { red, crear, app } = montar();
    expect(await app.dia(F, "es")).toMatchObject({ estado: { tipo: "listo" }, aviso: null });
    red.responder = () => "sin-red";
    red.reloj += 3_600_000;
    const reabierta = crear();
    const vistos: unknown[] = [];
    const r = await reabierta.dia(F, "es", { alGuardado: (x) => vistos.push(x.aviso) });
    expect(r).toMatchObject({ estado: { tipo: "listo", dia: { fecha: F } }, aviso: "sin-red" });
    expect(vistos).toEqual([null]);
    expect(reabierta.activo()).toBe(true);
    expect(await reabierta.dia("2027-01-09", "es")).toEqual({ estado: { tipo: "error" }, aviso: "sin-red" });
  });

  it("los capítulos también, y cada idioma va aparte", async () => {
    const { red, app } = montar();
    red.responder = () => [200, capitulo];
    await app.capitulo("gn", 1, "es");
    red.responder = () => "sin-red";
    red.reloj += 3_600_000;
    expect(await app.capitulo("gn", 1, "es")).toMatchObject({ estado: { tipo: "listo", capitulo: { referencia: "Génesis 1" } }, aviso: "sin-red" });
    expect(await app.capitulo("gn", 1, "en")).toMatchObject({ estado: { tipo: "error" } });
  });

  it("precarga siete días y no los vuelve a pedir en unas horas", async () => {
    const { app, pedir, red } = montar();
    await app.precargar(F, "es");
    expect(pedir).toHaveBeenCalledTimes(7);
    await app.precargar(F, "es");
    expect(pedir).toHaveBeenCalledTimes(7);
    red.responder = () => "sin-red";
    red.reloj += 3_600_000;
    expect(await app.dia("2027-01-07", "es")).toMatchObject({ estado: { tipo: "listo" } });
    red.reloj += 24 * 3_600_000;
    await app.precargar("2027-01-20", "es");
    expect(pedir.mock.calls.filter(([url]) => String(url).includes("2027-01-2"))).toHaveLength(1);
  });

  it("caduca a los treinta días y no crece sin límite", async () => {
    const { app, red, d } = montar();
    red.responder = () => [200, capitulo];
    for (let n = 1; n <= MAXIMO_GUARDADOS + 5; n += 1) await app.capitulo("sal", n, "es");
    expect([...d.datos.keys()].filter((k) => k.includes(".capitulo."))).toHaveLength(MAXIMO_GUARDADOS);
    red.responder = () => "sin-red";
    expect(await app.capitulo("sal", 1, "es")).toMatchObject({ estado: { tipo: "error" } });
    red.reloj += CADUCIDAD + 1;
    expect(await app.capitulo("sal", 60, "es")).toMatchObject({ estado: { tipo: "error" } });
  });

  it("dos pantallas que piden el mismo día hacen una sola petición", async () => {
    const { app, pedir } = montar();
    await Promise.all([app.dia(F, "es"), app.dia(F, "es")]);
    expect(pedir).toHaveBeenCalledTimes(1);
  });
});

describe("la copia pertenece a la cuenta", () => {
  it("se borra al cerrar sesión y las pantallas se enteran", async () => {
    const { app, d } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    await app.dia(F, "es");
    expect(d.textos()).toContain("Frase inventada");
    const antes = app.generacion();
    const aviso = vi.fn();
    app.suscribir(aviso);
    await app.alCambiarSesion("SIGNED_OUT", null, sinSesion);
    expect(d.textos()).toBe("");
    expect(app.generacion()).toBe(antes + 1);
    expect(aviso).toHaveBeenCalled();
  });

  it("se borra al cambiar de cuenta y la nueva no ve nada de la anterior", async () => {
    const { app, d, red } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    await app.dia(F, "es");
    await app.alCambiarSesion("SIGNED_IN", "berta", conSesion);
    expect(d.textos()).toBe("");
    red.responder = () => "sin-red";
    expect(await app.dia(F, "es")).toMatchObject({ estado: { tipo: "error" } });
  });

  it("una respuesta que llega tras cerrar sesión no se guarda ni se devuelve", async () => {
    const { app, d, red, pedir } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    let soltar: (r: Respuesta) => void = () => undefined;
    red.responder = () => new Promise<Respuesta>((ok) => (soltar = ok));
    const pendiente = app.dia(F, "es");
    await vi.waitFor(() => expect(pedir).toHaveBeenCalled());
    await app.alCambiarSesion("SIGNED_OUT", null, sinSesion);
    soltar([200, dia(F)]);
    expect(await pendiente).toBeNull();
    expect(d.textos()).toBe("");
  });

  it("sin red y con el token caducado no hay sesión en memoria, y lo guardado sigue", async () => {
    const { app, crear, red } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    await app.dia(F, "es");
    red.responder = () => "sin-red";
    red.reloj += 3_600_000;
    const reabierta = crear();
    await reabierta.alCambiarSesion("INITIAL_SESSION", null, conSesion);
    expect(await reabierta.dia(F, "es")).toMatchObject({ estado: { tipo: "listo" }, aviso: "sin-red" });
    await reabierta.alCambiarSesion("TOKEN_REFRESHED", "ana", conSesion);
    expect(reabierta.generacion()).toBe(0);
  });

  it("si la app se cerró a mitad de la salida, el siguiente arranque termina de borrar", async () => {
    const { app, crear, d } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    await app.dia(F, "es");
    const reabierta = crear();
    await reabierta.alCambiarSesion("INITIAL_SESSION", null, sinSesion);
    expect(d.textos()).toBe("");
  });
});

describe("manda el servidor", () => {
  it("si la cuenta pierde el acceso a los capítulos, lo guardado se sustituye", async () => {
    const { app, red, d } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    red.responder = () => [200, capitulo];
    await app.capitulo("gn", 1, "es");
    expect(d.textos()).toMatch(/inventad/);
    red.reloj += 3_600_000;
    red.responder = () => [403, { error: "sin-permiso" }];
    expect(await app.capitulo("gn", 1, "es")).toEqual({ estado: { tipo: "sin-permiso" }, aviso: null });
    expect(d.textos()).not.toMatch(/inventad/);
  });

  it("un fallo pasajero no borra lo guardado", async () => {
    const { app, red } = montar();
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    await app.dia(F, "es");
    red.reloj += 3_600_000;
    for (const respuesta of [[503, { error: "no-disponible" }], [200, dia(F, { bloqueo: "no-disponible" })], [200, dia(F, { bloqueo: "sin-sesion" })], [404, null]] as Respuesta[]) {
      red.responder = () => respuesta;
      const r = await app.dia(F, "es");
      expect(r?.aviso).toBe("sin-actualizar");
      expect(JSON.stringify(r)).toContain("Frase inventada");
    }
  });

  /** Lo que dejó en el dispositivo la versión que pedía suscripción para las lecturas del día. */
  const copiaAntigua = (t: number) => ({ [`${PREFIJO}dueno`]: "ana", [`${PREFIJO}activo`]: "1", [`${PREFIJO}dato.dia.es.${F}`]: JSON.stringify({ v: 1, dueno: "ana", t, d: dia(F, { bloqueo: "sin-permiso" }) }), [`${PREFIJO}dato.orden`]: JSON.stringify([`dia.es.${F}`]) });

  it("un día que se guardó bloqueado por falta de suscripción se refresca al abrir la app, sin esperar", async () => {
    const d = disco(copiaAntigua(Date.UTC(2027, 0, 1) - 60_000));
    const { app, pedir } = montar(d);
    await app.alCambiarSesion("INITIAL_SESSION", "ana", conSesion);
    await app.precargar(F, "es", 1);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(d.textos()).toContain("Frase inventada");
    expect(d.textos()).not.toContain("sin-permiso");
    // Control: ya con texto, la precarga no lo vuelve a pedir.
    await app.precargar(F, "es", 1);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it("sin red, un día antiguo bloqueado cuenta como no guardado y nunca se enseña su aviso", async () => {
    const { app, red } = montar(disco(copiaAntigua(Date.UTC(2027, 0, 1) - 60_000)));
    red.responder = () => "sin-red";
    const vistos = vi.fn();
    expect(await app.dia(F, "es", { alGuardado: vistos })).toEqual({ estado: { tipo: "error" }, aviso: "sin-red" });
    expect(vistos).not.toHaveBeenCalled();
  });

  it("al registrarse, los días vistos sin sesión se piden otra vez con la cuenta y se leen sin conexión", async () => {
    const { app, red, d } = montar();
    red.responder = () => [200, dia(F, { bloqueo: "sin-sesion" })];
    await app.dia(F, "es");
    expect(d.textos()).toContain("sin-sesion");
    await app.alCambiarSesion("SIGNED_IN", "ana", conSesion);
    expect(d.textos()).toBe("");
    red.responder = () => [200, dia(F)];
    await app.dia(F, "es");
    red.responder = () => "sin-red";
    red.reloj += 3_600_000;
    expect(await app.dia(F, "es")).toMatchObject({ estado: { tipo: "listo" }, aviso: "sin-red" });
    await app.alCambiarSesion("SIGNED_OUT", null, sinSesion);
    expect(await app.dia(F, "es")).toMatchObject({ estado: { tipo: "error" } });
  });

  it("apagado no enseña accesos y encendido sí", async () => {
    const { app, red, crear } = montar();
    await app.listo;
    expect(app.activo()).toBe(false);
    await app.dia(F, "es");
    expect(app.activo()).toBe(true);
    expect(app.rango()).toEqual({ desde: "2026-12-27", hasta: "2027-12-31" });
    red.reloj += 3_600_000;
    red.responder = () => [404, { error: "no-encontrado" }];
    expect(await app.dia(F, "es")).toEqual({ estado: { tipo: "apagado" }, aviso: null });
    expect(app.activo()).toBe(false);
    const reabierta = crear();
    await reabierta.listo;
    expect(reabierta.activo()).toBe(false);
  });

  it("manda el token y la base sin barra final", async () => {
    const { app, red, pedir } = montar();
    red.token = "tok";
    await app.dia(F, "es");
    const [url, init] = pedir.mock.calls[0]!;
    expect(url).toBe(`http://x/api/lecturas?fecha=${F}&lang=es`);
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });
});
