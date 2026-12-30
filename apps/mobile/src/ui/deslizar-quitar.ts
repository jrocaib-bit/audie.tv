/**
 * Lógica pura de quitar una tarjeta de Hoy deslizándola hacia un lado. El gesto empieza con `esDeslizarHorizontal`
 * (reproductor.ts): si el dedo va más en vertical que en horizontal, el toque sigue siendo del scroll.
 */

/** Velocidad (px/ms) a partir de la que un tirón corto también quita. */
const TIRON = 0.9;

/** Recorrido que hace falta para quitar: algo más de un cuarto del ancho, con mínimo y tope. */
export function umbralQuitar(ancho: number): number {
  return Math.min(140, Math.max(88, ancho * 0.28));
}

/**
 * Hacia dónde sale la tarjeta al soltar (-1 izquierda, 1 derecha), o 0 si vuelve a su sitio.
 * Sale pasado el umbral o con un tirón rápido desde la mitad. Si al soltar el dedo va claramente de vuelta, no sale.
 */
export function salidaAlSoltar(dx: number, vx: number, umbral: number): -1 | 0 | 1 {
  if (dx === 0) return 0;
  const lado = dx < 0 ? -1 : 1;
  const impulso = vx * lado;
  if (impulso < -0.3) return 0;
  const lejos = Math.abs(dx) >= umbral;
  const tiron = impulso >= TIRON && Math.abs(dx) >= umbral / 2;
  return lejos || tiron ? lado : 0;
}
