import type { CicloDominical, CicloFerial, ColorLiturgico, TiempoId } from "./liturgia";
import type { VersiculoPanel } from "./texto-panel";

/**
 * Lectura bíblica por capítulo y lecturas de la misa. Lógica pura compartida por la web y la app.
 * El texto llega de `/api/biblia/<libro>/<capitulo>` y `/api/lecturas?fecha=AAAA-MM-DD`. Aquí no hay versículos.
 */

/** Versículos seguidos de un capítulo dentro de un episodio, con las etiquetas de Torres Amat. */
export type TramoLectura = { episodio: string; capitulo: number; desde: string; hasta: string };

export type TipoLectura =
  | "primera" | "segunda" | "tercera" | "cuarta" | "quinta" | "sexta" | "septima"
  | "epistola" | "salmo" | "aclamacion" | "evangelio" | "evangelio-procesion";

/** Estado de una lectura en los datos, sin mirar quién la pide. */
export type EstadoLectura = "texto" | "sin-texto" | "incompleta" | "no-disponible";
/** `bloqueada`: hay texto, pero quien lo pide no tiene acceso. */
export type EstadoLecturaServida = EstadoLectura | "bloqueada";

export type VersiculoLectura = VersiculoPanel & { episodio: string };

/** Audio propio de una lectura o un capítulo, con sus tiempos. Todavía no existe ninguno: la API devuelve null. */
export type AudioLectura = { id: string; tiempos: { indice: number; t: number }[] };

export type MotivoServido = { codigo: string; texto: string };

export type OpcionServida = {
  clase: "principal" | "alternativa" | "breve";
  /** Opciones que van juntas en la misma misa (Sagrada Familia, Bautismo del Señor). */
  conjunto?: number;
  /** Cita con la numeración del leccionario: «Salmo 128 (127),1-2.3». */
  referencia: string;
  referenciaOriginal: string;
  audioId: string;
  estado: EstadoLecturaServida;
  motivo?: MotivoServido;
  episodios: string[];
  /** Torres Amat numera estos versículos de otra forma que la cita. */
  numeracionDistinta?: true;
  /** Torres Amat traduce la Vulgata, que cuenta este pasaje con otra redacción (Tobías). */
  otraRecension?: true;
  versiculos?: VersiculoLectura[];
  sincronizado?: boolean;
  /** Episodios de esta lectura cuyo audio no entra en la cuenta que la pide. Leer es gratis con cuenta; escuchar, no siempre. */
  audioCerrado?: string[];
  audio: AudioLectura | null;
};

export type LecturaServida = { id: string; tipo: TipoLectura; estado: EstadoLecturaServida; motivo?: MotivoServido; opciones: OpcionServida[] };

export type CelebracionServida = { id: string; nombre: string; rango: string };

export type MisaServida = {
  id: string;
  nombre: string;
  clase: "principal" | "alternativa" | "vigilia";
  color: ColorLiturgico;
  /** Feria de la que salen las lecturas en una memoria. */
  feria?: string;
  /** Lecturas de la memoria que sustituyen a las de la feria. */
  propias?: TipoLectura[];
  vigiliaDe?: string;
  lecturas: LecturaServida[];
};

export type LecturasDelDia = {
  fecha: string;
  /** Primer y último día con lecturas. */
  desde: string;
  hasta: string;
  idioma: "es" | "en";
  celebracion: CelebracionServida;
  otrasCelebraciones: (CelebracionServida & { color: ColorLiturgico })[];
  color: ColorLiturgico;
  tiempo: TiempoId;
  semana: number | null;
  cicloDominical: CicloDominical;
  cicloFerial: CicloFerial;
  notas: string[];
  credito: string | null;
  misas: MisaServida[];
};

export type CapituloLectura = {
  libro: { id: string; nombre: string };
  capitulo: number;
  referencia: string;
  idioma: "es" | "en";
  fuente: string;
  credito: string;
  muestra: boolean;
  episodios: string[];
  sincronizado: boolean;
  versiculos: VersiculoLectura[];
  audio: AudioLectura | null;
  /** Aclaración del capítulo, si la tiene. */
  nota?: string;
};

/** Fecha AAAA-MM-DD que existe en el calendario. */
export function fechaLecturaValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const dia = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === valor;
}

/** Último domingo del mes a la 01:00 UTC, que es cuando cambia la hora en la Unión Europea. */
function cambioDeHora(anio: number, mes: number): number {
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0, 1));
  return ultimo.getTime() - ultimo.getUTCDay() * 86_400_000;
}

/** Día natural en España, que es el que manda para las lecturas de hoy. Sin Intl: en los móviles no siempre está completo. */
export function diaEnMadrid(ahora: Date): string {
  const instante = ahora.getTime();
  const anio = ahora.getUTCFullYear();
  const verano = instante >= cambioDeHora(anio, 2) && instante < cambioDeHora(anio, 9);
  return new Date(instante + (verano ? 2 : 1) * 3_600_000).toISOString().slice(0, 10);
}

export function rutaLecturas(fecha: string | null, idioma: "es" | "en"): string {
  return `/api/lecturas?${fecha ? `fecha=${encodeURIComponent(fecha)}&` : ""}lang=${idioma}`;
}

export function rutaCapitulo(libro: string, capitulo: number, idioma: "es" | "en"): string {
  return `/api/biblia/${encodeURIComponent(libro)}/${capitulo}?lang=${idioma}`;
}

/** Número de la Vulgata del salmo hebreo, para el capítulo entero: 128 → «127», 116 → «114-115». */
export function salmoVulgata(n: number): string {
  if (n <= 8 || n >= 148) return String(n);
  if (n <= 10) return "9";
  if (n <= 113) return String(n - 1);
  if (n <= 115) return "113";
  if (n === 116) return "114-115";
  if (n <= 146) return String(n - 1);
  return "146-147";
}

/** «Génesis 1», «Salmo 128 (127)». */
export function referenciaCapitulo(libro: { id: string; nombre: string }, capitulo: number, idioma: "es" | "en"): string {
  if (libro.id !== "sal") return `${libro.nombre} ${capitulo}`;
  const vulgata = salmoVulgata(capitulo);
  const paren = idioma === "es" && vulgata !== String(capitulo) ? ` (${vulgata})` : "";
  return `${idioma === "en" ? "Psalm" : "Salmo"} ${capitulo}${paren}`;
}

/**
 * Versículos de los tramos, en su orden. Null si falta un episodio o una etiqueta: antes sin texto que con un hueco
 * o con versículos de otro sitio.
 */
export function versiculosDeTramos(tramos: readonly TramoLectura[], textos: ReadonlyMap<string, readonly VersiculoPanel[]>): VersiculoLectura[] | null {
  if (tramos.length === 0) return null;
  const salida: VersiculoLectura[] = [];
  for (const tramo of tramos) {
    const versiculos = textos.get(tramo.episodio);
    if (!versiculos) return null;
    const desde = versiculos.findIndex((item) => item.cap === tramo.capitulo && item.v === tramo.desde);
    const hasta = versiculos.findIndex((item) => item.cap === tramo.capitulo && item.v === tramo.hasta);
    if (desde < 0 || hasta < desde) return null;
    const trozo = versiculos.slice(desde, hasta + 1);
    if (trozo.some((item) => item.cap !== tramo.capitulo)) return null;
    salida.push(...trozo.map((item) => ({ ...item, episodio: tramo.episodio })));
  }
  return salida;
}

export type TiempoVersiculo = {
  capitulo: number;
  versiculo: number;
  inicio: number;
  fin: number;
};

export function tiemposDeManifiesto(value: unknown): TiempoVersiculo[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const tiempo = item as Partial<TiempoVersiculo>;
    if (typeof tiempo.capitulo !== "number" || typeof tiempo.versiculo !== "number" || typeof tiempo.inicio !== "number" || typeof tiempo.fin !== "number") return [];
    if (tiempo.fin < tiempo.inicio) return [];
    return [{ capitulo: tiempo.capitulo, versiculo: tiempo.versiculo, inicio: tiempo.inicio, fin: tiempo.fin }];
  });
}

export function estadoTiempos(tiempos: readonly TiempoVersiculo[]): "con-tiempos" | "sin-tiempos" {
  return tiempos.length > 0 ? "con-tiempos" : "sin-tiempos";
}

export function versiculoEnTiempo(tiempos: readonly TiempoVersiculo[], segundo: number): TiempoVersiculo | null {
  return tiempos.find((tiempo) => segundo >= tiempo.inicio && segundo < tiempo.fin) ?? null;
}

/** Segundo de entrada del pasaje. Null si el manifiesto no trae esa marca. */
export function inicioDelPasaje(
  tiempos: readonly TiempoVersiculo[] | null | undefined,
  capitulo: number,
  versiculo: number,
  versiculoFin = versiculo,
): number | null {
  if (!tiempos || tiempos.length === 0) return null;
  const exacto = tiempos.find((tiempo) => tiempo.capitulo === capitulo && tiempo.versiculo === versiculo);
  if (exacto) return exacto.inicio;
  const dentro = tiempos
    .filter((tiempo) => tiempo.capitulo === capitulo && tiempo.versiculo >= versiculo && tiempo.versiculo <= versiculoFin)
    .sort((a, b) => a.versiculo - b.versiculo);
  return dentro[0]?.inicio ?? null;
}
