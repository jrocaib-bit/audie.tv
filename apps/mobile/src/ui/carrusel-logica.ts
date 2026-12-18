/**
 * Lógica pura del carrusel de «Ahora». Solo un gesto del usuario puede pedir un cambio, y cada gesto
 * pide como mucho uno. Los desplazamientos programados (recolocar tras cambiar de episodio) nunca piden nada.
 */

/** Tiempo máximo esperando a que quien manda confirme el cambio. Después el carrusel vuelve a su sitio. */
export const ESPERA_CAMBIO_MS = 1500;

export type EstadoCarrusel = {
  /** Hay un arrastre del usuario sin asentar. */
  gesto: boolean;
  /** Cambio ya pedido que aún no ha llegado como nuevo `indice` o nueva `clave`. */
  pedido: { i: number; hasta: number } | null;
};

export const ESTADO_INICIAL: EstadoCarrusel = { gesto: false, pedido: null };

export type Asiento =
  | { tipo: "nada" }
  | { tipo: "cambiar"; i: number }
  | { tipo: "recolocar"; i: number };

/** Índice de la página más cercana a un desplazamiento, dentro de [0, n-1]. */
export function paginaDe(x: number, paso: number, n: number): number {
  if (!(paso > 0) || n <= 0 || !Number.isFinite(x)) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(x / paso)));
}

/**
 * Qué hacer cuando el desplazamiento se detiene. Sin gesto del usuario no se pide nada.
 * Con un cambio ya pedido y sin caducar tampoco: así el final del impulso y el temporizador de respaldo
 * no piden dos veces el mismo cambio.
 */
export function asentar(estado: EstadoCarrusel, { x, paso, n, indice, ahora }: { x: number; paso: number; n: number; indice: number; ahora: number }): { estado: EstadoCarrusel; asiento: Asiento } {
  if (estado.pedido && ahora < estado.pedido.hasta) return { estado: { ...estado, gesto: false }, asiento: { tipo: "nada" } };
  const i = paginaDe(x, paso, n);
  if (!estado.gesto) {
    // Desplazamiento que no viene del dedo: solo se corrige si quedó entre dos páginas.
    return { estado: { gesto: false, pedido: null }, asiento: Math.abs(x - indice * paso) > 2 ? { tipo: "recolocar", i: indice } : { tipo: "nada" } };
  }
  if (i !== indice) return { estado: { gesto: false, pedido: { i, hasta: ahora + ESPERA_CAMBIO_MS } }, asiento: { tipo: "cambiar", i } };
  return { estado: { gesto: false, pedido: null }, asiento: Math.abs(x - i * paso) > 2 ? { tipo: "recolocar", i } : { tipo: "nada" } };
}

/** El usuario empieza a arrastrar. */
export function empezarGesto(estado: EstadoCarrusel): EstadoCarrusel {
  return { ...estado, gesto: true };
}

/** Llegó un nuevo `indice` o una nueva `clave`: el cambio pedido queda resuelto. */
export function confirmar(estado: EstadoCarrusel): EstadoCarrusel {
  return { ...estado, pedido: null };
}
