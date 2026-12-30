/**
 * Qué queda en `subscription_status` cuando Apple dice algo. Sin red ni base de datos.
 *
 * Los avisos y las compras pueden llegar repetidos, tarde o desordenados, y un JWS antiguo sigue teniendo una firma
 * válida: aquí se decide si lo que llega es más reciente que lo guardado.
 */
import { esPremium } from "@/lib/es-premium";
import type { Entorno, TransaccionApple } from "./apple";

export type FilaSuscripcion = {
  user_id: string;
  status: string;
  updated_at: string;
  source: string | null;
  product_id: string | null;
  original_transaction_id: string | null;
  latest_transaction_id: string | null;
  expires_at: string | null;
  environment: string | null;
  revoked_at: string | null;
  auto_renew_status: boolean | null;
};

export type CambioSuscripcion = Partial<Omit<FilaSuscripcion, "user_id" | "updated_at">>;

export type Novedad = {
  transaccion: TransaccionApple;
  autoRenovar?: boolean | null;
  /** Fin del periodo de gracia: el acceso sigue hasta ahí aunque la transacción haya caducado. */
  gracia?: number | null;
  /** Apple da la suscripción por terminada (EXPIRED, GRACE_PERIOD_EXPIRED). */
  terminada?: boolean;
  /** Fecha de revocación de un REFUND o REVOKE. */
  revocada?: number | null;
};

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
const ms = (fecha: string | null): number | null => (fecha === null ? null : new Date(fecha).getTime());
/** Sin fecha de caducidad no caduca nunca. */
const hasta = (fecha: number | null): number => fecha ?? Infinity;

/** Acceso concedido a mano: activo y sin caducidad. Apple nunca lo retira. */
export function esConcesionManual(fila: Pick<FilaSuscripcion, "status" | "source" | "expires_at" | "revoked_at">): boolean {
  return fila.status === "active" && fila.source !== "apple" && fila.expires_at === null && fila.revoked_at === null;
}

/** Los campos que cambian, o null si lo guardado ya vale. */
export function cambioDeSuscripcion(fila: FilaSuscripcion, novedad: Novedad, ahora: number = Date.now()): CambioSuscripcion | null {
  const siguiente = calcular(fila, novedad, ahora);
  if (!siguiente) return null;
  const distintos = Object.entries(siguiente).filter(([clave, valor]) => {
    const previo = fila[clave as keyof CambioSuscripcion];
    const esFecha = clave === "expires_at" || clave === "revoked_at";
    return esFecha ? ms(previo as string | null) !== ms(valor as string | null) : previo !== valor;
  });
  return distintos.length > 0 ? (Object.fromEntries(distintos) as CambioSuscripcion) : null;
}

function calcular(fila: FilaSuscripcion, novedad: Novedad, ahora: number): CambioSuscripcion | null {
  const t = novedad.transaccion;
  const revocada = novedad.revocada ?? t.revocada;
  const expira = novedad.gracia != null ? Math.max(novedad.gracia, t.expira ?? 0) : t.expira;
  const activa = revocada === null && !novedad.terminada && hasta(expira) > ahora;
  const renovacion: CambioSuscripcion = novedad.autoRenovar == null ? {} : { auto_renew_status: novedad.autoRenovar };
  const identidad: CambioSuscripcion = { product_id: t.producto, original_transaction_id: t.original, latest_transaction_id: t.id, environment: t.entorno, ...renovacion };
  const completo: CambioSuscripcion = { ...identidad, source: "apple", status: activa ? "active" : "inactive", expires_at: iso(expira), revoked_at: iso(revocada) };

  const misma = fila.original_transaction_id === t.original;
  // A una concesión manual solo se le apunta la suscripción, para que nadie más pueda usarla.
  if (esConcesionManual(fila)) return misma || activa ? identidad : null;

  const guardada = ms(fila.expires_at);
  const vigente = esPremium(fila, ahora);

  if (!misma) {
    // Otra suscripción distinta de la guardada solo entra si da acceso y mejora lo que hay.
    if (!activa) return fila.original_transaction_id === null && !vigente ? completo : null;
    if (!vigente || mejorEntorno(t.entorno, fila.environment)) return completo;
    return t.entorno === fila.environment && hasta(expira) > hasta(guardada) ? completo : null;
  }

  const revocadaEn = ms(fila.revoked_at);
  if (revocadaEn !== null && revocada === null) {
    // Un JWS firmado antes del reembolso no devuelve el acceso. Uno posterior (nuevo alta, reembolso anulado), sí.
    return t.firmada > revocadaEn ? completo : null;
  }
  const otroPeriodo = t.id !== fila.latest_transaction_id;
  if (otroPeriodo && revocadaEn === null && hasta(expira) < hasta(guardada)) return null;
  if (revocada !== null || novedad.terminada) return completo;
  // Mismo periodo con una fecha anterior a la guardada: hay gracia o prórroga, y eso manda.
  if (vigente && hasta(expira) <= hasta(guardada)) return { ...identidad, latest_transaction_id: fila.latest_transaction_id ?? t.id };
  return completo;
}

function mejorEntorno(nuevo: Entorno, guardado: string | null): boolean {
  return nuevo === "Production" && guardado === "Sandbox";
}
