/**
 * Lecturas y capítulos en la app: red, copia en el dispositivo y cuenta. Sin React ni React Native: el almacenamiento,
 * el token y `fetch` llegan por parámetro.
 *
 * Reglas:
 * - Lo guardado pertenece a la cuenta que lo descargó. Al cerrar sesión o cambiar de cuenta se borra.
 * - Cada cambio de cuenta abre una generación. Una respuesta que llega con otra generación ni se guarda ni se enseña.
 * - Sin red se lee lo guardado durante 30 días. Con red manda siempre la respuesta del servidor.
 * - Las lecturas del día son gratis con cuenta. Un día guardado cuando pedían suscripción no cuenta como guardado: se
 *   vuelve a pedir en cuanto hay red. Los capítulos siguen las reglas de siempre.
 * - Que no haya sesión en memoria no significa que se haya cerrado: sin red y con el token caducado, Supabase tampoco la
 *   devuelve. Solo se borra con el aviso de salida o si ya no queda ninguna sesión guardada en el dispositivo.
 */
import {
  bloqueoDeMisa,
  estadoDeCapitulo,
  estadoDeDia,
  rutaCapitulo,
  rutaLecturas,
  sumarDias,
  type EstadoCapitulo,
  type EstadoDia,
  type RangoFechas,
} from "@audite/domain";

export type AlmacenLecturas = {
  getItem(clave: string): Promise<string | null>;
  setItem(clave: string, valor: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiRemove(claves: string[]): Promise<void>;
};

type Idioma = "es" | "en";
/** `sin-red`: no hubo respuesta. `sin-actualizar`: la hubo, pero no sirve para sustituir lo guardado. */
export type AvisoLectura = "sin-red" | "sin-actualizar" | null;
export type Resultado<E> = { estado: E; aviso: AvisoLectura };

export const PREFIJO = "audite.lecturas.v1.";
const PREFIJO_DATO = `${PREFIJO}dato.`;
const CLAVE_ORDEN = `${PREFIJO_DATO}orden`;
const CLAVE_DUENO = `${PREFIJO}dueno`;
const CLAVE_ACTIVO = `${PREFIJO}activo`;
const ANONIMO = "anonimo";

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
export const CADUCIDAD = 30 * DIA;
export const MAXIMO_GUARDADOS = 80;
export const DIAS_PRECARGA = 7;
const FRESCO = 10 * MINUTO;
const FRESCO_PRECARGA = 12 * 60 * MINUTO;
const ESPERA = 15_000;

type Sobre = { v: 1; dueno: string; t: number; d: unknown };
type Pedido<E> = { clave: string; ruta: string; leer: (estado: number, cuerpo: unknown) => E };
export type OpcionesCarga<E> = { alGuardado?: (resultado: Resultado<E>) => void; forzar?: boolean; precarga?: boolean };

/** Bloqueos de una respuesta de lecturas o de capítulo. */
function bloqueos(estado: EstadoDia | EstadoCapitulo): Set<string> {
  if (estado.tipo === "sin-sesion" || estado.tipo === "sin-permiso") return new Set([estado.tipo]);
  if (estado.tipo !== "listo" || !("dia" in estado)) return new Set();
  return new Set(estado.dia.misas.flatMap((misa) => bloqueoDeMisa(misa) ?? []));
}

export function crearLecturas(op: { almacen: AlmacenLecturas; base: string; token: () => Promise<string | null>; mock?: () => string | null; pedir?: typeof fetch; ahora?: () => number }) {
  const { almacen } = op;
  const ahora = op.ahora ?? Date.now;
  const base = op.base.replace(/\/+$/, "");
  const oyentes = new Set<() => void>();
  const enCurso = new Map<string, Promise<{ estado: number; cuerpo: unknown } | null>>();
  let dueno = ANONIMO;
  let generacion = 0;
  let activo = false;
  let rango: RangoFechas | null = null;
  /** Escrituras y borrados, de uno en uno: un borrado nunca se cruza con un guardado a medias. */
  let cola: Promise<unknown> = Promise.resolve();

  const avisar = () => oyentes.forEach((oyente) => oyente());
  const encolar = (tarea: () => Promise<void>): Promise<void> => {
    const hecha = cola.then(tarea).catch(() => undefined);
    cola = hecha;
    return hecha;
  };

  const listo = Promise.all([almacen.getItem(CLAVE_DUENO), almacen.getItem(CLAVE_ACTIVO)])
    .then(([id, marca]) => {
      dueno = id || ANONIMO;
      activo = marca === "1";
      avisar();
    })
    .catch(() => undefined);

  function marcarActivo(valor: boolean) {
    if (valor === activo) return;
    activo = valor;
    avisar();
    void encolar(() => almacen.setItem(CLAVE_ACTIVO, valor ? "1" : "0"));
  }

  async function borrarDatos() {
    const claves = (await almacen.getAllKeys()).filter((clave) => clave.startsWith(PREFIJO_DATO));
    if (claves.length > 0) await almacen.multiRemove(claves);
  }

  function cambiarDueno(siguiente: string): Promise<void> {
    if (siguiente === dueno) return cola.then(() => undefined);
    dueno = siguiente;
    generacion += 1;
    avisar();
    // El dueño se apunta después de borrar. Si la app se cierra a medias, el siguiente arranque vuelve a borrar.
    return encolar(async () => {
      await borrarDatos();
      await almacen.setItem(CLAVE_DUENO, siguiente);
    });
  }

  /** Avisos de la sesión de Supabase. `haySesionGuardada` mira si queda una sesión en el dispositivo. */
  async function alCambiarSesion(evento: string, userId: string | null, haySesionGuardada: () => Promise<boolean>): Promise<void> {
    await listo;
    if (userId) return cambiarDueno(userId);
    if (evento === "SIGNED_OUT") return cambiarDueno(ANONIMO);
    const esperada = generacion;
    const queda = await haySesionGuardada().catch(() => true);
    if (!queda && esperada === generacion) return cambiarDueno(ANONIMO);
  }

  async function leerGuardado(clave: string): Promise<Sobre | null> {
    try {
      const sobre = JSON.parse((await almacen.getItem(PREFIJO_DATO + clave)) ?? "null") as Partial<Sobre> | null;
      if (!sobre || sobre.v !== 1 || sobre.dueno !== dueno || typeof sobre.t !== "number") return null;
      return Math.abs(ahora() - sobre.t) > CADUCIDAD ? null : (sobre as Sobre);
    } catch {
      return null;
    }
  }

  async function leerOrden(): Promise<string[]> {
    try {
      const orden = JSON.parse((await almacen.getItem(CLAVE_ORDEN)) ?? "[]") as unknown;
      return Array.isArray(orden) ? orden.filter((clave): clave is string => typeof clave === "string") : [];
    } catch {
      return [];
    }
  }

  function guardar(clave: string, cuerpo: unknown, esperada: number): Promise<void> {
    return encolar(async () => {
      if (esperada !== generacion) return;
      const sobre: Sobre = { v: 1, dueno, t: ahora(), d: cuerpo };
      const orden = [...(await leerOrden()).filter((otra) => otra !== clave), clave];
      const sobran = orden.splice(0, Math.max(0, orden.length - MAXIMO_GUARDADOS));
      if (sobran.length > 0) await almacen.multiRemove(sobran.map((otra) => PREFIJO_DATO + otra));
      // Primero el orden: si falta espacio para el dato, la clave ya está apuntada y se limpiará.
      await almacen.setItem(CLAVE_ORDEN, JSON.stringify(orden));
      await almacen.setItem(PREFIJO_DATO + clave, JSON.stringify(sobre));
    });
  }

  function olvidar(clave: string, esperada: number): Promise<void> {
    return encolar(async () => {
      if (esperada === generacion) await almacen.multiRemove([PREFIJO_DATO + clave]);
    });
  }

  /** Null si no hubo respuesta. */
  function pedir(ruta: string): Promise<{ estado: number; cuerpo: unknown } | null> {
    const llave = `${generacion}|${ruta}`;
    const previa = enCurso.get(llave);
    if (previa) return previa;
    const nueva = (async () => {
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), ESPERA);
      try {
        const token = await op.token();
        const mock = op.mock?.();
        const headers: Record<string, string> = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(mock ? { "x-texto-mock": mock } : {}) };
        const respuesta = await (op.pedir ?? fetch)(`${base}${ruta}`, { headers, cache: "no-store", signal: corte.signal });
        return { estado: respuesta.status, cuerpo: (await respuesta.json().catch(() => null)) as unknown };
      } catch {
        return null;
      } finally {
        clearTimeout(reloj);
        enCurso.delete(llave);
      }
    })();
    enCurso.set(llave, nueva);
    return nueva;
  }

  /** Null si la cuenta cambió mientras tanto: lo que llegó ya no es de quien mira la pantalla. */
  async function cargar<E extends EstadoDia | EstadoCapitulo>({ clave, ruta, leer }: Pedido<E>, opciones: OpcionesCarga<E>): Promise<Resultado<E> | null> {
    await listo;
    const esperada = generacion;
    const sobre = await leerGuardado(clave);
    if (esperada !== generacion) return null;
    const leido = sobre ? leer(200, sobre.d) : null;
    const guardado = leido?.tipo === "listo" && !bloqueos(leido).has("temporal") ? leido : null;
    if (guardado && sobre) {
      apuntarRango(guardado);
      const edad = Math.abs(ahora() - sobre.t);
      const vale = opciones.precarga ? edad < FRESCO_PRECARGA : edad < FRESCO && bloqueos(guardado).size === 0;
      opciones.alGuardado?.({ estado: guardado, aviso: null });
      if (vale && !opciones.forzar) return { estado: guardado, aviso: null };
    }

    const respuesta = await pedir(ruta);
    if (esperada !== generacion) return null;
    if (!respuesta) return guardado ? { estado: guardado, aviso: "sin-red" } : { estado: leer(0, null), aviso: "sin-red" };
    const estado = leer(respuesta.estado, respuesta.cuerpo);
    if (estado.tipo === "error") return guardado ? { estado: guardado, aviso: "sin-actualizar" } : { estado, aviso: null };
    if (estado.tipo === "apagado") {
      marcarActivo(false);
      return { estado, aviso: null };
    }
    marcarActivo(true);
    apuntarRango(estado);
    // Con cuenta en la app, un «sin sesión» es un token que no llegó. Igual que un fallo al mirar la cuenta, no quita lo guardado.
    const cierre = bloqueos(estado);
    if (cierre.has("temporal") || (cierre.has("sin-sesion") && dueno !== ANONIMO)) {
      return guardado ? { estado: guardado, aviso: "sin-actualizar" } : { estado, aviso: null };
    }
    if (estado.tipo === "listo") await guardar(clave, respuesta.cuerpo, esperada);
    else if (guardado) await olvidar(clave, esperada);
    return esperada === generacion ? { estado, aviso: null } : null;
  }

  function apuntarRango(estado: EstadoDia | EstadoCapitulo) {
    const nuevo = estado.tipo === "fuera-de-rango" ? estado.rango : estado.tipo === "listo" && "dia" in estado ? { desde: estado.dia.desde, hasta: estado.dia.hasta } : null;
    if (!nuevo || (rango && rango.desde === nuevo.desde && rango.hasta === nuevo.hasta)) return;
    rango = nuevo;
    avisar();
  }

  const dia = (fecha: string, idioma: Idioma, opciones: OpcionesCarga<EstadoDia> = {}) =>
    cargar<EstadoDia>({ clave: `dia.${idioma}.${fecha}`, ruta: rutaLecturas(fecha, idioma), leer: estadoDeDia }, opciones);

  const capitulo = (libro: string, n: number, idioma: Idioma, opciones: OpcionesCarga<EstadoCapitulo> = {}) =>
    cargar<EstadoCapitulo>({ clave: `capitulo.${idioma}.${libro}.${n}`, ruta: rutaCapitulo(libro, n, idioma), leer: estadoDeCapitulo }, opciones);

  /** Descarga hoy y los días siguientes, de uno en uno. Se para sin red, fuera de rango o si cambia la cuenta. */
  async function precargar(hoy: string, idioma: Idioma, dias = DIAS_PRECARGA): Promise<void> {
    for (let i = 0; i < dias; i += 1) {
      const resultado = await dia(sumarDias(hoy, i), idioma, { precarga: true });
      if (!resultado || resultado.aviso || resultado.estado.tipo !== "listo") return;
    }
  }

  return {
    listo,
    dia,
    capitulo,
    precargar,
    alCambiarSesion,
    suscribir(oyente: () => void) {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
    /** Cambia con cada cuenta. Las pantallas la usan para vaciarse y volver a cargar. */
    generacion: () => generacion,
    /** El servidor tiene la lectura encendida. Hasta saberlo no se enseña ningún acceso. */
    activo: () => activo,
    rango: () => rango,
  };
}
