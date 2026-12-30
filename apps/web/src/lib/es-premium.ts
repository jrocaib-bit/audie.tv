import "server-only";

export type EstadoSuscripcion = { status?: string | null; expires_at?: string | null; revoked_at?: string | null };

/**
 * Fuente única del derecho «premium» (solo servidor): estado activo, sin caducar y sin revocar.
 *
 * Se apoya en la fuente que ya existe: la tabla `subscription_status` (`LibraryPort.getSubscription`,
 * ruta de audio) y su `status` (`SubscriptionState = "none" | "pending" | "active" | "inactive"`).
 * Igual que `puedeEscuchar` con `AUDIO_ACCESO=suscripcion`, solo `"active"` da derecho.
 * Las concesiones manuales no tienen `expires_at`; las suscripciones de Apple sí. Una fecha ilegible no da derecho.
 *
 * - No existe columna ni estado `trialing`. Si la prueba de 7 días se guarda como `"active"` mientras el
 *   derecho está vigente (lo habitual), cuenta como premium. `"pending"` NO se considera premium
 *   (no está documentado como prueba). No hay Stripe.
 * - Todo lo demás (sin fila, `"none"`, `"inactive"`, desconocido, null, sin sesión) es false.
 * - La lista de internos (`AUDIO_EMAILS_PERMITIDOS`) es del audio y NO cuenta aquí. Al revés sí: con
 *   `AUDIO_ACCESO=internos`, `"active"` también abre el audio de pago.
 */
export function esPremium(estado: EstadoSuscripcion | null | undefined, ahora: number = Date.now()): boolean {
  if (estado?.status !== "active" || estado.revoked_at != null) return false;
  return estado.expires_at == null || new Date(estado.expires_at).getTime() > ahora;
}

/** Columnas que necesita `esPremium`. */
export const COLUMNAS_PREMIUM = "status, expires_at, revoked_at";
