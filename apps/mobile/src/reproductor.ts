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
