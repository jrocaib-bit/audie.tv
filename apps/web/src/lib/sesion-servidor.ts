/**
 * Origen de sesión de las rutas protegidas (audio y texto). SOLO SERVIDOR.
 * Un único sitio que lee el token, crea el cliente de servicio y resuelve el usuario.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { haceFaltaSuscripcion, type UsuarioAudio } from "@/lib/audio-acceso";
import { COLUMNAS_PREMIUM, esPremium } from "@/lib/es-premium";

export function tokenDePeticion(request: Request): string {
  return request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
}

/** Cliente con la clave de servicio, o null si falta configuración. */
export function clienteServicio(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url || !clave) return null;
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * `status` efectivo de la suscripción (null si no hay fila): si está caducada o revocada, `"inactive"`.
 * Devuelve null si no se ha podido leer. Nunca lanza.
 */
async function leerSuscripcion(cliente: SupabaseClient, userId: string): Promise<{ status: string | null } | null> {
  try {
    const fila = await cliente.from("subscription_status").select(COLUMNAS_PREMIUM).eq("user_id", userId).maybeSingle();
    if (fila.error) return null;
    const status: unknown = fila.data?.status;
    if (typeof status !== "string") return { status: null };
    return { status: status === "active" && !esPremium(fila.data) ? "inactive" : status };
  } catch {
    return null;
  }
}

/**
 * Usuario del token. `pideSuscripcion` decide, ya con la cuenta, si se lee también `subscription_status`.
 * Devuelve null si el token no vale. Si falla la lectura de la suscripción, `subscriptionStatus` es null y no abre nada.
 */
export async function usuarioDeToken(cliente: SupabaseClient, token: string, pideSuscripcion: (usuario: UsuarioAudio) => boolean): Promise<UsuarioAudio | null> {
  const sesion = await cliente.auth.getUser(token);
  const user = sesion.data.user;
  if (sesion.error || !user) return null;
  const usuario: UsuarioAudio = { email: user.email ?? null, subscriptionStatus: null, anonima: user.is_anonymous === true };
  if (!pideSuscripcion(usuario)) return usuario;
  const suscripcion = await leerSuscripcion(cliente, user.id);
  return { ...usuario, subscriptionStatus: suscripcion?.status ?? null };
}

/** Para `usuarioDeToken` y `cuentaRegistrada`: lee la suscripción solo si el modo de audio actual la necesita para esta cuenta. */
export function suscripcionParaAudio(usuario: UsuarioAudio): boolean {
  return haceFaltaSuscripcion(usuario, process.env.AUDIO_ACCESO, process.env.AUDIO_EMAILS_PERMITIDOS);
}

/** `usuario` es null si la cuenta vale pero no se ha podido leer su suscripción. */
export type CuentaRegistrada = { usuario: UsuarioAudio | null };

/** Lo que espera `cuentaRegistrada` a la suscripción. Solo sirve para informar, así que no puede retener el texto. */
const ESPERA_SUSCRIPCION_MS = 1500;

async function conLimite<T>(promesa: Promise<T>, ms: number): Promise<T | null> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((resolver) => {
    reloj = setTimeout(() => resolver(null), ms);
  });
  try {
    return await Promise.race([promesa, limite]);
  } finally {
    clearTimeout(reloj);
  }
}

/**
 * Cuenta registrada del token, para lo que es gratis con cuenta. Las anónimas de Supabase (`is_anonymous`) no lo son.
 * A diferencia de `usuarioDeToken`, separa un token que no vale (`sin-sesion`) de un fallo del servicio de cuentas
 * (`no-disponible`): ninguno de los dos abre nada, pero lo segundo se arregla reintentando y no entrando otra vez.
 * Si la suscripción falla o tarda, la cuenta sigue valiendo, con `usuario` a null.
 */
export async function cuentaRegistrada(cliente: SupabaseClient, token: string, pideSuscripcion: (usuario: UsuarioAudio) => boolean): Promise<CuentaRegistrada | "sin-sesion" | "no-disponible"> {
  try {
    const { data, error } = await cliente.auth.getUser(token);
    if (error) {
      const estado = error.status ?? 0;
      return estado >= 400 && estado < 500 && estado !== 408 && estado !== 429 ? "sin-sesion" : "no-disponible";
    }
    if (!data.user || data.user.is_anonymous === true) return "sin-sesion";
    const usuario: UsuarioAudio = { email: data.user.email ?? null, subscriptionStatus: null, anonima: false };
    if (!pideSuscripcion(usuario)) return { usuario };
    const suscripcion = await conLimite(leerSuscripcion(cliente, data.user.id), ESPERA_SUSCRIPCION_MS);
    return { usuario: suscripcion && { ...usuario, subscriptionStatus: suscripcion.status } };
  } catch {
    return "no-disponible";
  }
}
