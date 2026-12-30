/** Lectura y escritura de `subscription_status` para las compras. SOLO SERVIDOR, con la service role. */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cambioDeSuscripcion, type FilaSuscripcion, type Novedad } from "./derecho";

const TABLA = "subscription_status";
const COLUMNAS = "user_id, status, updated_at, source, product_id, original_transaction_id, latest_transaction_id, expires_at, environment, revoked_at, auto_renew_status";
const INTENTOS = 4;
const DUPLICADA = "23505";

/** La suscripción ya abre otra cuenta. */
export class SuscripcionAjena extends Error {}
/** La base de datos no responde o no deja escribir. Se arregla reintentando. */
export class AlmacenCaido extends Error {}

async function buscar(cliente: SupabaseClient, columna: "user_id" | "original_transaction_id", valor: string): Promise<FilaSuscripcion | null> {
  const { data, error } = await cliente.from(TABLA).select(COLUMNAS).eq(columna, valor).maybeSingle();
  if (error) throw new AlmacenCaido(error.message);
  return data as FilaSuscripcion | null;
}

export const filaDeUsuario = (cliente: SupabaseClient, userId: string) => buscar(cliente, "user_id", userId);
export const filaDeSuscripcion = (cliente: SupabaseClient, original: string) => buscar(cliente, "original_transaction_id", original);

function filaNueva(userId: string): FilaSuscripcion {
  return {
    user_id: userId, status: "none", updated_at: "", source: null, product_id: null, original_transaction_id: null,
    latest_transaction_id: null, expires_at: null, environment: null, revoked_at: null, auto_renew_status: null,
  };
}

/**
 * Aplica la novedad a la cuenta y devuelve la fila resultante. Repetirla no cambia nada.
 * Una compra y un aviso de Apple pueden llegar a la vez: solo se escribe si la fila sigue como se leyó; si no, se
 * vuelve a leer y a decidir.
 */
export async function guardarNovedad(cliente: SupabaseClient, userId: string, novedad: Novedad): Promise<FilaSuscripcion> {
  const { original } = novedad.transaccion;
  for (let intento = 0; intento < INTENTOS; intento += 1) {
    const duena = await filaDeSuscripcion(cliente, original);
    if (duena && duena.user_id !== userId) throw new SuscripcionAjena();
    const previa = duena ?? (await filaDeUsuario(cliente, userId));
    const fila = previa ?? filaNueva(userId);
    const cambio = cambioDeSuscripcion(fila, novedad);
    if (!cambio) return fila;
    const escrita = { ...cambio, updated_at: new Date().toISOString() };
    const { data, error } = previa
      ? await cliente.from(TABLA).update(escrita).eq("user_id", userId).eq("updated_at", previa.updated_at).select(COLUMNAS)
      : await cliente.from(TABLA).insert({ ...fila, ...escrita }).select(COLUMNAS);
    // Duplicada: otra petición se ha adelantado. Al releer se ve si la suscripción ya es de otra cuenta.
    if (error && error.code !== DUPLICADA) throw new AlmacenCaido(error.message);
    const guardada = (data as FilaSuscripcion[] | null)?.[0];
    if (guardada) return guardada;
  }
  throw new AlmacenCaido("sin-turno");
}
