/** Bus en memoria: quien compra, restaura o escucha a StoreKit avisa aquí, y las pantallas se enteran. */

/**
 * - `otra-cuenta`: la suscripción es de otra cuenta de Audite.
 * - `rechazada`: el servidor no reconoce la compra.
 * - `red` y `servidor`: no se ha podido comprobar. Se reintenta sola, la transacción sigue abierta.
 * - `tienda`: ha fallado el App Store.
 */
export type ErrorCompra = "sin-sesion" | "otra-cuenta" | "rechazada" | "red" | "servidor" | "tienda";

export type EventoCompra =
  | { tipo: "verificada"; activo: boolean; producto: string | null }
  | { tipo: "pendiente" }
  | { tipo: "cancelada" }
  | { tipo: "error"; error: ErrorCompra };

const oyentes = new Set<(evento: EventoCompra) => void>();

export function emitirCompra(evento: EventoCompra): void {
  for (const oyente of [...oyentes]) oyente(evento);
}

export function escucharCompras(oyente: (evento: EventoCompra) => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/** Evento de un error de StoreKit, por el código que da expo-iap. */
export function eventoDeErrorTienda(error: unknown): EventoCompra {
  const codigo = (error as { code?: unknown } | null)?.code;
  if (codigo === "user-cancelled") return { tipo: "cancelada" };
  if (codigo === "deferred-payment" || codigo === "pending") return { tipo: "pendiente" };
  return { tipo: "error", error: codigo === "network-error" ? "red" : "tienda" };
}
