/**
 * Pantallas de lectura: fechas, misas, opciones, capítulos vecinos, estados y textos de interfaz.
 * Lógica pura compartida por la web y la app. Los nombres de meses y días van escritos aquí para no depender del
 * Intl de cada dispositivo.
 */
import type { IndiceBiblia, LibroIndice } from "./indice-biblia";
import { librosDelIndice, nombreDeCapitulo } from "./indice-biblia";
import { fechaLecturaValida, type CapituloLectura, type LecturaServida, type LecturasDelDia, type MisaServida, type OpcionServida, type TipoLectura, type VersiculoLectura } from "./lectura";
import type { ColorLiturgico } from "./liturgia";
import { estaSincronizado, marcasDeTiempo, tiempoValido, versiculoActual } from "./texto-panel";

type Idioma = "es" | "en";
export type RangoFechas = { desde: string; hasta: string };

// ---- Fechas -------------------------------------------------------------------------------

const DIA_MS = 86_400_000;
const MESES: Record<Idioma, readonly string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
/** De lunes a domingo. */
const DIAS: Record<Idioma, readonly string[]> = {
  es: ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
};
const DIAS_CORTOS: Record<Idioma, readonly string[]> = {
  es: ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};

const ms = (fecha: string) => Date.parse(`${fecha}T00:00:00Z`);
const iso = (valor: number) => new Date(valor).toISOString().slice(0, 10);
/** 0 es lunes. */
const diaSemana = (fecha: string) => (new Date(ms(fecha)).getUTCDay() + 6) % 7;

export function sumarDias(fecha: string, dias: number): string {
  return iso(ms(fecha) + dias * DIA_MS);
}

/** Los siete días de la semana de `fecha`, de lunes a domingo. */
export function semanaDe(fecha: string): string[] {
  const lunes = sumarDias(fecha, -diaSemana(fecha));
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

export function dentroDeRango(fecha: string, rango: RangoFechas): boolean {
  return fecha >= rango.desde && fecha <= rango.hasta;
}

/** La fecha del rango más cercana. */
export function acotarFecha(fecha: string, rango: RangoFechas): string {
  return fecha < rango.desde ? rango.desde : fecha > rango.hasta ? rango.hasta : fecha;
}

/**
 * Los siete días de la tira. Es la semana de `fecha`, de lunes a domingo, salvo en los bordes del rango: ahí la ventana
 * se desplaza para no enseñar días sin lecturas. Sin rango conocido, la semana tal cual.
 */
export function tiraDeDias(fecha: string, rango: RangoFechas | null): string[] {
  if (!rango) return semanaDe(fecha);
  const lunes = semanaDe(acotarFecha(fecha, rango))[0]!;
  const ultimo = sumarDias(rango.hasta, -6);
  const antes = lunes > ultimo ? ultimo : lunes;
  const inicio = antes < rango.desde ? rango.desde : antes;
  return Array.from({ length: 7 }, (_, i) => sumarDias(inicio, i));
}

/** Fecha que se abre: la pedida si existe en el calendario y hoy en otro caso. */
export function fechaPedida(valor: string | null | undefined, hoy: string): string {
  return fechaLecturaValida(valor) ? valor : hoy;
}

/** Mes «AAAA-MM» con `delta` meses de diferencia. */
export function sumarMeses(mes: string, delta: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + delta;
  return `${String(Math.floor(total / 12)).padStart(4, "0")}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Semanas del mes, de lunes a domingo. Null en los huecos de los meses vecinos. */
export function semanasDelMes(mes: string): (string | null)[][] {
  const primero = `${mes}-01`;
  const total = Math.round((ms(`${sumarMeses(mes, 1)}-01`) - ms(primero)) / DIA_MS);
  const celdas: (string | null)[] = [...Array<null>(diaSemana(primero)).fill(null), ...Array.from({ length: total }, (_, i) => sumarDias(primero, i))];
  while (celdas.length % 7 !== 0) celdas.push(null);
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}

export function nombreDeMes(mes: string, idioma: Idioma): string {
  const nombre = MESES[idioma][Number(mes.slice(5, 7)) - 1] ?? "";
  return idioma === "en" ? `${nombre} ${mes.slice(0, 4)}` : `${nombre} de ${mes.slice(0, 4)}`;
}

export function diasCortos(idioma: Idioma): readonly string[] {
  return DIAS_CORTOS[idioma];
}

/** «lun», «Mon». */
export function diaCorto(fecha: string, idioma: Idioma): string {
  return DIAS_CORTOS[idioma][diaSemana(fecha)] ?? "";
}

/** «lunes, 28 de diciembre de 2026», «Monday, December 28, 2026». */
export function fechaLarga(fecha: string, idioma: Idioma): string {
  return `${DIAS[idioma][diaSemana(fecha)] ?? ""}, ${fechaSinDia(fecha, idioma)}`;
}

/** «28 de diciembre de 2026», «December 28, 2026». */
export function fechaSinDia(fecha: string, idioma: Idioma): string {
  const dia = Number(fecha.slice(8, 10));
  const mes = MESES[idioma][Number(fecha.slice(5, 7)) - 1] ?? "";
  return idioma === "en" ? `${mes} ${dia}, ${fecha.slice(0, 4)}` : `${dia} de ${mes} de ${fecha.slice(0, 4)}`;
}

// ---- Celebración y misas ------------------------------------------------------------------

const RANGOS: Record<string, { es: string; en: string }> = {
  feria: { es: "Feria", en: "Weekday" },
  domingo: { es: "Domingo", en: "Sunday" },
  fiesta: { es: "Fiesta", en: "Feast" },
  solemnidad: { es: "Solemnidad", en: "Solemnity" },
  triduo: { es: "Triduo Pascual", en: "Paschal Triduum" },
  "memoria-obligatoria": { es: "Memoria obligatoria", en: "Memorial" },
  "memoria-libre": { es: "Memoria libre", en: "Optional memorial" },
  conmemoracion: { es: "Conmemoración", en: "Commemoration" },
  "conmemoracion-difuntos": { es: "Conmemoración", en: "Commemoration" },
};

export function nombreDeRango(rango: string, idioma: Idioma): string {
  return RANGOS[rango]?.[idioma] ?? "";
}

const COLORES: Record<ColorLiturgico, { es: string; en: string }> = {
  morado: { es: "Morado", en: "Purple" },
  blanco: { es: "Blanco", en: "White" },
  verde: { es: "Verde", en: "Green" },
  rojo: { es: "Rojo", en: "Red" },
  rosa: { es: "Rosa", en: "Rose" },
};

export function nombreDeColor(color: ColorLiturgico, idioma: Idioma): string {
  return COLORES[color][idioma];
}

/**
 * Misa que se abre primero: la del día, o la primera principal si ese día no la tiene. Las vísperas nunca van delante.
 * El Jueves Santo es la de la Cena del Señor, porque la Crismal se celebra solo en la catedral.
 */
export function misaInicial<T extends Pick<MisaServida, "id" | "clase">>(misas: readonly T[]): T | null {
  return misas.find((misa) => misa.id === "dia") ?? misas.find((misa) => misa.clase === "principal" && misa.id !== "crismal") ?? misas[0] ?? null;
}

const LECTURAS: Record<TipoLectura, { es: [string, string]; en: [string, string] }> = {
  primera: { es: ["Primera lectura", "1.ª lectura"], en: ["First reading", "1st reading"] },
  segunda: { es: ["Segunda lectura", "2.ª lectura"], en: ["Second reading", "2nd reading"] },
  tercera: { es: ["Tercera lectura", "3.ª lectura"], en: ["Third reading", "3rd reading"] },
  cuarta: { es: ["Cuarta lectura", "4.ª lectura"], en: ["Fourth reading", "4th reading"] },
  quinta: { es: ["Quinta lectura", "5.ª lectura"], en: ["Fifth reading", "5th reading"] },
  sexta: { es: ["Sexta lectura", "6.ª lectura"], en: ["Sixth reading", "6th reading"] },
  septima: { es: ["Séptima lectura", "7.ª lectura"], en: ["Seventh reading", "7th reading"] },
  epistola: { es: ["Epístola", "Epístola"], en: ["Epistle", "Epistle"] },
  salmo: { es: ["Salmo responsorial", "Salmo"], en: ["Responsorial psalm", "Psalm"] },
  aclamacion: { es: ["Aclamación antes del Evangelio", "Aclamación"], en: ["Gospel acclamation", "Acclamation"] },
  evangelio: { es: ["Evangelio", "Evangelio"], en: ["Gospel", "Gospel"] },
  "evangelio-procesion": { es: ["Evangelio de la procesión", "Procesión"], en: ["Gospel at the procession", "Procession"] },
};

export function nombreDeLectura(tipo: TipoLectura, idioma: Idioma): string {
  return LECTURAS[tipo][idioma][0];
}

/** «Salmo 104 (103),1-2» → «Salmo 104». «Ex 15,1-2» → «Ex 15». */
function capituloDeReferencia(referencia: string): string {
  return (referencia.split(/[,:]/)[0] ?? "").replace(/\s*\(.*\)/, "").trim();
}

/** Rótulos cortos del índice de una misa. Un tipo repetido (los salmos de la Vigilia) se distingue por su cita. */
export function rotulosDelIndice(lecturas: readonly Pick<LecturaServida, "tipo" | "opciones">[], idioma: Idioma): string[] {
  return lecturas.map((lectura) => {
    const corto = LECTURAS[lectura.tipo][idioma][1];
    const repetida = lecturas.filter((otra) => otra.tipo === lectura.tipo).length > 1;
    const cita = lectura.opciones[0] ? capituloDeReferencia(lectura.opciones[0].referencia) : "";
    return repetida && cita ? cita : corto;
  });
}

export function nombreDeOpcion(opcion: Pick<OpcionServida, "clase">, idioma: Idioma): string {
  if (opcion.clase === "breve") return idioma === "en" ? "Short form" : "Forma breve";
  if (opcion.clase === "alternativa") return idioma === "en" ? "Alternative" : "Alternativa";
  return idioma === "en" ? "Main reading" : "Lectura principal";
}

export type Eleccion = Readonly<Record<string, number>>;

/**
 * Elige una opción de una lectura. Las opciones que comparten conjunto van juntas en la misma misa, así que al
 * cambiar de conjunto cambian también las demás lecturas que lo tienen.
 */
export function elegirOpcion(lecturas: readonly LecturaServida[], eleccion: Eleccion, lecturaId: string, indice: number): Eleccion {
  const conjunto = lecturas.find((item) => item.id === lecturaId)?.opciones[indice]?.conjunto;
  const salida: Record<string, number> = { ...eleccion, [lecturaId]: indice };
  if (conjunto == null) return salida;
  for (const lectura of lecturas) {
    if (lectura.id === lecturaId) continue;
    const pareja = lectura.opciones.findIndex((opcion) => opcion.conjunto === conjunto);
    if (pareja >= 0) salida[lectura.id] = pareja;
  }
  return salida;
}

/**
 * Motivo por el que quien lee no ve el texto de la misa, o null si no hay ninguna lectura bloqueada. Con cuenta las
 * lecturas del día son gratis, así que solo falta entrar o ha fallado algo. `sin-permiso` queda en copias antiguas de
 * la app, de cuando pedían suscripción: también es `temporal`, porque se arregla volviendo a pedirlas.
 */
export function bloqueoDeMisa(misa: Pick<MisaServida, "lecturas">): "sin-sesion" | "temporal" | null {
  const codigos = new Set(misa.lecturas.flatMap((lectura) => lectura.opciones).filter((opcion) => opcion.estado === "bloqueada").map((opcion) => opcion.motivo?.codigo));
  if (codigos.size === 0) return null;
  return codigos.has("sin-sesion") ? "sin-sesion" : "temporal";
}

type LugarPedido = { misa?: string | null; lectura?: string | null; opcion?: string | null };

/** Misa, lectura y opción de la dirección, si existen ese día. Lo que no existe se ignora y el día se abre como siempre. */
export function lugarInicial(misas: readonly MisaServida[], pedido: LugarPedido): { misaId: string; lectura: number | null; eleccion: Eleccion } {
  const pedida = misas.find((misa) => misa.id === pedido.misa);
  const misa = pedida ?? misaInicial(misas);
  const posicion = Number(pedido.lectura) - 1;
  const lectura = !pedido.misa || pedida ? misa?.lecturas[posicion] : undefined;
  if (!misa || !lectura) return { misaId: misa?.id ?? "", lectura: null, eleccion: {} };
  const opcion = Number(pedido.opcion) - 1;
  return { misaId: misa.id, lectura: posicion, eleccion: opcion > 0 && lectura.opciones[opcion] ? elegirOpcion(misa.lecturas, {}, lectura.id, opcion) : {} };
}

/** Motivo común de una misa sin ninguna cita (Témporas), para decirlo una vez. Null si hay algo que leer. */
export function motivoDeMisaVacia(misa: Pick<MisaServida, "lecturas">): string | null {
  if (misa.lecturas.some((lectura) => lectura.opciones.length > 0)) return null;
  return misa.lecturas.find((lectura) => lectura.motivo)?.motivo?.texto ?? null;
}

/** Lo que enseña la tarjeta «Evangelio del día». Sin texto bíblico. */
export type EvangelioDelDia = { fecha: string; celebracion: string; color: ColorLiturgico; referencia: string | null };

type MisaConCitas = Pick<MisaServida, "id" | "clase"> & { lecturas: readonly { tipo: TipoLectura; opciones: readonly Pick<OpcionServida, "referencia">[] }[] };

export function evangelioDelDia(dia: Pick<LecturasDelDia, "fecha" | "celebracion" | "color"> & { misas: readonly MisaConCitas[] }): EvangelioDelDia {
  const lectura = misaInicial(dia.misas)?.lecturas.find((item) => item.tipo === "evangelio");
  return { fecha: dia.fecha, celebracion: dia.celebracion.nombre, color: dia.color, referencia: lectura?.opciones[0]?.referencia ?? null };
}

// ---- Versículos ---------------------------------------------------------------------------

/** Lo que separa un versículo del anterior: otro capítulo, un salto dentro del mismo, o nada. */
export function corteAntes(versiculos: readonly Pick<VersiculoLectura, "cap" | "v">[], indice: number): "capitulo" | "salto" | null {
  const actual = versiculos[indice];
  const previo = versiculos[indice - 1];
  if (!actual || !previo) return null;
  if (previo.cap !== actual.cap) return "capitulo";
  const paso = Number.parseInt(actual.v, 10) - Number.parseInt(previo.v, 10);
  return paso === 0 || paso === 1 ? null : "salto";
}

/**
 * Índice del versículo que suena, o -1. Vale el audio propio de la lectura cuando exista o el episodio del que sale
 * el texto si sus versículos tienen tiempos. Sin tiempos no hay versículo actual.
 */
export function versiculoQueSuena(texto: Pick<CapituloLectura, "versiculos" | "audio">, suena: { id: string; segundo: number } | null): number {
  if (!suena) return -1;
  if (texto.audio && texto.audio.id === suena.id) {
    const marcas = texto.audio.tiempos.filter((marca) => marca.indice < texto.versiculos.length).sort((a, b) => a.t - b.t || a.indice - b.indice);
    return versiculoActual(marcas, suena.segundo);
  }
  const propios = texto.versiculos.flatMap((versiculo, indice) => (versiculo.episodio === suena.id ? [{ indice, t: versiculo.t }] : []));
  if (!estaSincronizado(propios)) return -1;
  const local = versiculoActual(marcasDeTiempo(propios), suena.segundo);
  return local < 0 ? -1 : (propios[local]?.indice ?? -1);
}

/**
 * Por dónde se empieza a escuchar un pasaje en cada uno de sus episodios: el segundo de su primer versículo.
 * Sin ese tiempo no hay `segundo` y se empieza por el principio: entrar en el segundo versículo se saltaría el primero.
 */
export function entradasDeAudio(episodios: readonly string[], versiculos: readonly Pick<VersiculoLectura, "episodio" | "t">[] | undefined): { id: string; segundo?: number }[] {
  return episodios.map((id) => {
    const t = versiculos?.find((versiculo) => versiculo.episodio === id)?.t;
    return tiempoValido(t) ? { id, segundo: t } : { id };
  });
}

// ---- Capítulos ----------------------------------------------------------------------------

/** Dirección del lector de capítulos en la web pública. */
export function rutaLeerCapitulo(idioma: string, libro: string, capitulo: number): string {
  return `/${idioma}/biblia/leer?libro=${encodeURIComponent(libro)}&capitulo=${capitulo}`;
}

export type CapituloVecino = { libro: string; capitulo: number; nombre: string };

/** Capítulo anterior y siguiente en el orden de la Biblia, también de un libro a otro. */
export function capitulosVecinos(indice: IndiceBiblia, libroId: string, capitulo: number, idioma: Idioma): { anterior: CapituloVecino | null; siguiente: CapituloVecino | null } {
  const libros = librosDelIndice(indice);
  const pos = libros.findIndex((libro) => libro.id === libroId);
  const libro = libros[pos];
  const lugar = libro?.capitulos.findIndex((item) => item.n === capitulo) ?? -1;
  if (!libro || lugar < 0) return { anterior: null, siguiente: null };
  const vecino = (de: LibroIndice | undefined, n: number | undefined): CapituloVecino | null => (de && n != null ? { libro: de.id, capitulo: n, nombre: nombreDeCapitulo(de, n, idioma) } : null);
  const previo = libros[pos - 1];
  const proximo = libros[pos + 1];
  return {
    anterior: lugar > 0 ? vecino(libro, libro.capitulos[lugar - 1]?.n) : vecino(previo, previo?.capitulos.at(-1)?.n),
    siguiente: lugar < libro.capitulos.length - 1 ? vecino(libro, libro.capitulos[lugar + 1]?.n) : vecino(proximo, proximo?.capitulos[0]?.n),
  };
}

/** Capítulo que se abre. Lo que no existe en el índice cae al primer capítulo del libro, o a Génesis 1. */
export function capituloPedido(indice: IndiceBiblia, libroId: string | null | undefined, capitulo: string | number | null | undefined): { libro: LibroIndice; capitulo: number } {
  const libros = librosDelIndice(indice);
  const libro = libros.find((item) => item.id === libroId) ?? (libros[0] as LibroIndice);
  const n = Number(capitulo);
  return { libro, capitulo: libro.capitulos.some((item) => item.n === n) ? n : (libro.capitulos[0]?.n ?? 1) };
}

// ---- Respuestas de la API -----------------------------------------------------------------

export type EstadoDia =
  | { tipo: "listo"; dia: LecturasDelDia }
  | { tipo: "fuera-de-rango"; rango: RangoFechas }
  | { tipo: "apagado" }
  | { tipo: "error" };

export type EstadoCapitulo =
  | { tipo: "listo"; capitulo: CapituloLectura }
  | { tipo: "sin-texto"; motivo: string | null }
  | { tipo: "sin-sesion" }
  | { tipo: "sin-permiso" }
  | { tipo: "apagado" }
  | { tipo: "error" };

const objeto = (valor: unknown): Record<string, unknown> | null => (valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null);

function versiculosValidos(valor: unknown): boolean {
  return Array.isArray(valor) && valor.every((item) => {
    const fila = objeto(item);
    return fila !== null && typeof fila.v === "string" && typeof fila.texto === "string" && typeof fila.cap === "number" && typeof fila.episodio === "string";
  });
}

/** Comprueba lo que la pantalla usa. El servidor ya valida los datos con un esquema estricto. */
export function leerDia(valor: unknown): LecturasDelDia | null {
  const dia = objeto(valor);
  const celebracion = objeto(dia?.celebracion);
  if (!dia || !fechaLecturaValida(dia.fecha) || !fechaLecturaValida(dia.desde) || !fechaLecturaValida(dia.hasta)) return null;
  if (typeof celebracion?.nombre !== "string" || typeof dia.color !== "string" || !(dia.color in COLORES)) return null;
  if (!Array.isArray(dia.misas) || !Array.isArray(dia.notas) || !Array.isArray(dia.otrasCelebraciones)) return null;
  const bien = (dia.misas as unknown[]).every((misa) => {
    const lecturas = objeto(misa)?.lecturas;
    return Array.isArray(lecturas) && lecturas.every((lectura) => {
      const fila = objeto(lectura);
      return fila !== null && typeof fila.id === "string" && typeof fila.tipo === "string" && fila.tipo in LECTURAS && Array.isArray(fila.opciones)
        && fila.opciones.every((opcion) => {
          const dato = objeto(opcion);
          return dato !== null && typeof dato.referencia === "string" && Array.isArray(dato.episodios) && (dato.versiculos === undefined || versiculosValidos(dato.versiculos));
        });
    });
  });
  return bien ? (valor as LecturasDelDia) : null;
}

export function leerCapitulo(valor: unknown): CapituloLectura | null {
  const dato = objeto(valor);
  if (!dato || typeof objeto(dato.libro)?.id !== "string" || typeof dato.capitulo !== "number" || typeof dato.referencia !== "string") return null;
  return Array.isArray(dato.episodios) && versiculosValidos(dato.versiculos) ? (valor as CapituloLectura) : null;
}

export function estadoDeDia(estado: number, cuerpo: unknown): EstadoDia {
  if (estado === 200) {
    const dia = leerDia(cuerpo);
    return dia ? { tipo: "listo", dia } : { tipo: "error" };
  }
  const dato = objeto(cuerpo);
  if (estado !== 404) return { tipo: "error" };
  if (dato?.error === "fecha-sin-lecturas" && fechaLecturaValida(dato.desde) && fechaLecturaValida(dato.hasta)) {
    return { tipo: "fuera-de-rango", rango: { desde: dato.desde, hasta: dato.hasta } };
  }
  return dato?.error === "no-encontrado" ? { tipo: "apagado" } : { tipo: "error" };
}

export function estadoDeCapitulo(estado: number, cuerpo: unknown): EstadoCapitulo {
  if (estado === 200) {
    const capitulo = leerCapitulo(cuerpo);
    return capitulo ? { tipo: "listo", capitulo } : { tipo: "error" };
  }
  const dato = objeto(cuerpo);
  if (estado === 401) return { tipo: "sin-sesion" };
  if (estado === 403) return { tipo: "sin-permiso" };
  if (estado !== 404) return { tipo: "error" };
  if (dato?.error === "sin-texto") {
    const motivo = objeto(dato.motivo)?.texto;
    return { tipo: "sin-texto", motivo: typeof motivo === "string" ? motivo : null };
  }
  return dato?.error === "no-encontrado" ? { tipo: "apagado" } : { tipo: "error" };
}

// ---- Textos de interfaz -------------------------------------------------------------------

const TEXTOS_ES = {
  evangelioDelDia: "Evangelio del día",
  lecturasDelDia: "Lecturas del día",
  leerLecturas: "Leer las lecturas",
  hoy: "Hoy",
  volverHoy: "Volver a hoy",
  calendario: "Calendario",
  cerrarCalendario: "Cerrar el calendario",
  semanaAnterior: "Semana anterior",
  semanaSiguiente: "Semana siguiente",
  mesAnterior: "Mes anterior",
  mesSiguiente: "Mes siguiente",
  dias: "Días",
  misas: "Misas de este día",
  tambien: "También se celebra",
  indice: "Lecturas de esta misa",
  opciones: "Opciones de lectura",
  lecturaAnterior: "Anterior",
  lecturaSiguiente: "Siguiente",
  cargando: "Cargando las lecturas",
  cargandoCapitulo: "Cargando el capítulo",
  error: "Las lecturas no han cargado.",
  errorCapitulo: "El capítulo no ha cargado.",
  reintentar: "Reintentar",
  registro: "Con una cuenta gratis lees las lecturas de la misa de cada día. No hace falta suscripción.",
  registroAccion: "Crear cuenta gratis o entrar",
  registroLectura: "Crea tu cuenta gratis o entra para leerla",
  soloPremium: (texto: string) => `${texto} · Premium`,
  sinSesion: "Entra en tu cuenta para leer el texto.",
  entrar: "Entrar",
  sinPermiso: "El texto llega con Audite Premium.",
  prueba: "Prueba 7 días gratis",
  temporal: "No hemos podido comprobar tu cuenta.",
  bloqueada: "El texto de esta lectura está cerrado.",
  fueraDeRango: (desde: string, hasta: string) => `Tenemos lecturas del ${desde} al ${hasta}.`,
  irA: (fecha: string) => `Ir al ${fecha}`,
  numeracion: "Torres Amat numera estos versículos de otra forma. Aquí ves sus números.",
  recension: "Torres Amat traduce la Vulgata, que cuenta este pasaje con otras palabras.",
  escuchar: "Escuchar",
  escucharParte: (n: number, total: number) => `Escuchar, parte ${n} de ${total}`,
  escucharEpisodio: "Escuchar el episodio",
  enPreparacion: "El audio de este episodio está en preparación.",
  audio: "Audio",
  pausar: "Pausar",
  reanudar: "Reanudar",
  leer: "Leer",
  leerCapitulo: "Leer el capítulo",
  modoBiblia: "Al elegir un capítulo",
  introBiblia: "Los libros siguen el orden de la Biblia. Abre un libro y elige si quieres escuchar o leer cada capítulo.",
  libro: "Libro",
  capitulo: "Capítulo",
  elegirCapitulo: "Elegir capítulo",
  cerrarSelector: "Cerrar",
  capituloAnterior: "Capítulo anterior",
  capituloSiguiente: "Capítulo siguiente",
  capitulos: "Capítulos",
  porCapitulos: "Por capítulos",
  sinTexto: "Todavía no tenemos el texto de este capítulo.",
  noDisponible: "La lectura todavía no está disponible.",
  leerEnEspanol: "Leer en español",
  versiculo: "Versículo",
  salmo: "Salmo",
  ajustes: "Letra y color",
  sinRed: "Sin conexión. Estás leyendo lo guardado en este dispositivo.",
  sinActualizar: "No se ha podido actualizar. Estás leyendo lo guardado en este dispositivo.",
  errorSinRed: "Esta lectura no está guardada en el dispositivo. Conéctate y vuelve a intentarlo.",
};

export type TextosLectura = typeof TEXTOS_ES;

const TEXTOS_EN: TextosLectura = {
  evangelioDelDia: "Gospel of the day",
  lecturasDelDia: "Readings of the day",
  leerLecturas: "Read the readings",
  hoy: "Today",
  volverHoy: "Back to today",
  calendario: "Calendar",
  cerrarCalendario: "Close the calendar",
  semanaAnterior: "Previous week",
  semanaSiguiente: "Next week",
  mesAnterior: "Previous month",
  mesSiguiente: "Next month",
  dias: "Days",
  misas: "Masses for this day",
  tambien: "Also celebrated",
  indice: "Readings of this Mass",
  opciones: "Reading options",
  lecturaAnterior: "Previous",
  lecturaSiguiente: "Next",
  cargando: "Loading the readings",
  cargandoCapitulo: "Loading the chapter",
  error: "The readings could not be loaded.",
  errorCapitulo: "The chapter could not be loaded.",
  reintentar: "Try again",
  registro: "With a free account you can read the Mass readings of every day. No subscription needed.",
  registroAccion: "Create a free account or sign in",
  registroLectura: "Create your free account or sign in to read it",
  soloPremium: (texto) => `${texto} · Premium`,
  sinSesion: "Sign in to read the text.",
  entrar: "Sign in",
  sinPermiso: "The text comes with Audite Premium.",
  prueba: "Try 7 days free",
  temporal: "We could not check your account.",
  bloqueada: "The text of this reading is locked.",
  fueraDeRango: (desde, hasta) => `We have readings from ${desde} to ${hasta}.`,
  irA: (fecha) => `Go to ${fecha}`,
  numeracion: "Torres Amat numbers these verses differently. You see its numbers here.",
  recension: "Torres Amat translates the Vulgate, which tells this passage in other words.",
  escuchar: "Listen",
  escucharParte: (n, total) => `Listen, part ${n} of ${total}`,
  escucharEpisodio: "Listen to the episode",
  enPreparacion: "The audio of this episode is on its way.",
  audio: "Audio",
  pausar: "Pause",
  reanudar: "Resume",
  leer: "Read",
  leerCapitulo: "Read the chapter",
  modoBiblia: "When you pick a chapter",
  introBiblia: "The books follow the order of the Bible. Open a book and choose whether to listen to each chapter or read it.",
  libro: "Book",
  capitulo: "Chapter",
  elegirCapitulo: "Pick a chapter",
  cerrarSelector: "Close",
  capituloAnterior: "Previous chapter",
  capituloSiguiente: "Next chapter",
  capitulos: "Chapters",
  porCapitulos: "By chapter",
  sinTexto: "We don’t have the text of this chapter in English yet.",
  noDisponible: "This reading is not available yet.",
  leerEnEspanol: "Read in Spanish",
  versiculo: "Verse",
  salmo: "Psalm",
  ajustes: "Text size and colour",
  sinRed: "No connection. You are reading what is saved on this device.",
  sinActualizar: "Could not refresh. You are reading what is saved on this device.",
  errorSinRed: "This reading is not saved on the device. Connect and try again.",
};

export function textosLectura(idioma: string): TextosLectura {
  return idioma === "en" ? TEXTOS_EN : TEXTOS_ES;
}
