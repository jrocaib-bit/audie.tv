import { vecino } from "./cola";

/**
 * Lógica pura del reproductor: barra de tiempo, posición optimista, saltos de ±15 s y
 * play/pausa inmediato. Sin React para poder probarla con vitest.
 */

/** Segundos de cada salto adelante o atrás. */
export const SALTO_SEGUNDOS = 15;
/** Distancia a la que se da por llegada la posición que informa el reproductor. */
export const TOLERANCIA_BUSQUEDA = 1.5;
/** Tiempo máximo que se mantiene la posición optimista si el reproductor no la confirma. */
export const ESPERA_BUSQUEDA_MS = 2000;
/** Tiempo máximo que se mantiene el icono de play o pausa si el reproductor no lo confirma. */
export const ESPERA_PLAY_MS = 1500;

export function limitar(valor: number, minimo: number, maximo: number): number {
  if (!Number.isFinite(valor)) return minimo;
  return Math.min(Math.max(valor, minimo), Math.max(minimo, maximo));
}

/** Coordenada horizontal dentro de la barra (px) a segundos. Fuera de la barra se queda en 0 o en el máximo. */
export function xASegundos(x: number, ancho: number, maximo: number): number {
  if (!(ancho > 0) || !(maximo > 0)) return 0;
  return limitar(x / ancho, 0, 1) * maximo;
}

/**
 * Punto de inicio del toque dentro de la barra. Durante el arrastre la posición es este punto más
 * `gestureState.dx`, que se mide en coordenadas de página. Así no se depende de `locationX` en los
 * movimientos, que en nativo puede venir referido a otra vista. Si `locationX` del primer toque no
 * cuadra con la barra, se usa la página menos el origen medido con `measureInWindow`.
 */
export function xInicial({ locationX, pageX, origen, ancho }: { locationX: number; pageX: number; origen: number | null; ancho: number }): number {
  const valido = Number.isFinite(locationX) && locationX >= -1 && locationX <= ancho + 1;
  if (valido) return locationX;
  if (origen != null && Number.isFinite(pageX)) return pageX - origen;
  return Number.isFinite(locationX) ? locationX : 0;
}

/** Búsqueda pedida que el reproductor aún no ha confirmado. */
export type Busqueda = { objetivo: number; hasta: number };

export function nuevaBusqueda(objetivo: number, ahora: number, espera = ESPERA_BUSQUEDA_MS): Busqueda {
  return { objetivo, hasta: ahora + espera };
}

/** La búsqueda sigue pendiente mientras no caduque y el reproductor no informe una posición cercana. Una vez llega, se descarta. */
export function actualizarBusqueda(b: Busqueda | null, real: number, ahora: number, tolerancia = TOLERANCIA_BUSQUEDA): Busqueda | null {
  if (!b) return null;
  if (ahora >= b.hasta) return null;
  if (Math.abs(real - b.objetivo) <= tolerancia) return null;
  return b;
}

/** Posición que se enseña: la buscada mientras siga pendiente, si no la real. */
export function posicionMostrada(real: number, b: Busqueda | null): number {
  return b ? b.objetivo : real;
}

/** Destino de un salto relativo. Parte de la búsqueda pendiente, así varios toques seguidos se suman. */
export function destinoDeSalto(real: number, b: Busqueda | null, delta: number, duracion: number): number {
  return limitar(posicionMostrada(real, b) + delta, 0, duracion);
}

/** Play o pausa pedido que el reproductor aún no ha confirmado. */
export type Intencion = { sonando: boolean; hasta: number };

export function nuevaIntencion(sonando: boolean, ahora: number, espera = ESPERA_PLAY_MS): Intencion {
  return { sonando, hasta: ahora + espera };
}

export function actualizarIntencion(i: Intencion | null, real: boolean, ahora: number): Intencion | null {
  if (!i) return null;
  if (ahora >= i.hasta || i.sonando === real) return null;
  return i;
}

export function sonandoMostrado(real: boolean, i: Intencion | null): boolean {
  return i ? i.sonando : real;
}

/**
 * Duración de la transición de la barra fina del mini reproductor. Avances pequeños hacia delante
 * (reproducción normal) se animan durante un intervalo de actualización, así la barra avanza continua
 * sin ir por detrás. Saltos grandes o hacia atrás se aplican al momento.
 */
export function duracionTransicion(anterior: number, siguiente: number, intervaloMs: number, saltoMax = 0.02): number {
  const d = siguiente - anterior;
  if (d <= 0 || d > saltoMax) return 0;
  return intervaloMs;
}

/** Deslizar el mini reproductor: decide si el gesto pide siguiente, anterior o nada. */
export function accionDeDeslizar(dx: number, vx: number, umbral = 60, velocidad = 0.5): "siguiente" | "anterior" | null {
  const fuerte = Math.abs(dx) >= umbral || (Math.abs(vx) >= velocidad && Math.abs(dx) >= umbral / 3);
  if (!fuerte) return null;
  return dx < 0 ? "siguiente" : "anterior";
}

/** El gesto es horizontal y claro: se puede quitar el toque al botón para deslizar. */
export function esDeslizarHorizontal(dx: number, dy: number, minimo = 12): boolean {
  return Math.abs(dx) > minimo && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/** El gesto es hacia abajo y claro: la cabecera de «Ahora» puede quedarse el toque para cerrar. */
export function esDeslizarAbajo(dx: number, dy: number, minimo = 12): boolean {
  return dy > minimo && dy > Math.abs(dx) * 1.5;
}

/** Al soltar: cierra si se bajó lo bastante o con un tirón rápido. */
export function cierraAlSoltar(dy: number, vy: number, umbral = 80, velocidad = 0.8): boolean {
  return dy >= umbral || (vy >= velocidad && dy >= umbral / 3);
}

/**
 * Ventana nativa: ids que faltan al final para que tras `indiceActual` vengan los `queridos`.
 * Solo se añade al final. Si lo que hay detrás del actual ya no coincide con lo querido, no se añade nada
 * (insertar delante reconstruye la lista nativa y corta el audio).
 */
export function faltanEnVentana(ventana: readonly string[], indiceActual: number, queridos: readonly string[]): string[] {
  for (let k = 0; k < queridos.length; k += 1) {
    const hay = ventana[indiceActual + 1 + k];
    if (hay === undefined) return indiceActual + 1 + k === ventana.length ? queridos.slice(k) : [];
    if (hay !== queridos[k]) return [];
  }
  return [];
}

/**
 * Paso inmediato con la lista nativa: si el vecino pedido ya está justo al lado del índice esperado,
 * se avanza o retrocede en la lista sin recargar. Devuelve el índice de destino o null si hay que cargar.
 */
export function pasoEnVentana(ventana: readonly string[], indiceEsperado: number, dir: 1 | -1, id: string): number | null {
  const destino = indiceEsperado + dir;
  return ventana[destino] === id ? destino : null;
}

/**
 * Cambio de pista que informa el reproductor nativo. Se acepta si cuadra con la ventana actual:
 * la lista nativa no tiene más pistas que la ventana (si tiene más, es un estado viejo de antes de la última carga)
 * y el índice existe en ella. La ventana puede ir por delante del nativo justo después de añadir al final.
 */
export function cambioNativoValido({ indice, pistasNativas, ventana, esperado }: { indice: number; pistasNativas: number; ventana: readonly string[]; esperado: number }): boolean {
  if (indice === esperado) return false;
  if (pistasNativas > ventana.length) return false;
  if (indice < 0 || indice >= pistasNativas) return false;
  return ventana[indice] !== undefined;
}

export type Paso = { tipo: "ventana"; destino: number; id: string; pos: number } | { tipo: "cargar"; id: string; pos: number };

/**
 * Siguiente (dir 1) o anterior (dir -1) en la cola. Con el audio cargado y el vecino al lado en la lista nativa,
 * se pasa en la lista (`ventana`). Si no, hay que cargarlo. null si no hay vecino.
 * Se parte del índice esperado y de la posición de cola ya actualizados por el paso anterior, no del estado
 * que informa el nativo, así dos pasos seguidos avanzan dos episodios.
 */
export function decidirPaso({ cola, pos, ventana, indiceEsperado, cargado, dir, grabado }: { cola: readonly string[]; pos: number; ventana: readonly string[]; indiceEsperado: number; cargado: boolean; dir: 1 | -1; grabado: (id: string) => boolean }): Paso | null {
  const v = vecino(cola, pos, dir, grabado);
  if (!v) return null;
  const destino = cargado ? pasoEnVentana(ventana, indiceEsperado, dir, v.id) : null;
  return destino != null ? { tipo: "ventana", destino, id: v.id, pos: v.pos } : { tipo: "cargar", id: v.id, pos: v.pos };
}
