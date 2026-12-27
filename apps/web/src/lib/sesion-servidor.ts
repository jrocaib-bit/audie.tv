/**
 * Origen de sesión de las rutas protegidas (audio y texto). SOLO SERVIDOR.
 * Un único sitio que lee el token, crea el cliente de servicio y resuelve el usuario.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { UsuarioAudio } from "@/lib/audio-acceso";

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
 * Usuario del token. `conSuscripcion` lee también `subscription_status`.
 * Devuelve null si el token no vale.
 */
export async function usuarioDeToken(cliente: SupabaseClient, token: string, conSuscripcion: boolean): Promise<UsuarioAudio | null> {
  const sesion = await cliente.auth.getUser(token);
  const user = sesion.data.user;
  if (sesion.error || !user) return null;
  let subscriptionStatus: string | null = null;
  if (conSuscripcion) {
    const fila = await cliente.from("subscription_status").select("status").eq("user_id", user.id).maybeSingle();
    subscriptionStatus = typeof fila.data?.status === "string" ? fila.data.status : null;
  }
  return { email: user.email ?? null, subscriptionStatus };
}

/** `usuario` es null si la cuenta vale pero no se ha podido leer su suscripción. */
export type CuentaRegistrada = { usuario: UsuarioAudio | null };

/**
 * Cuenta registrada del token, para lo que es gratis con cuenta. Las anónimas de Supabase (`is_anonymous`) no lo son.
 * A diferencia de `usuarioDeToken`, separa un token que no vale (`sin-sesion`) de un fallo del servicio de cuentas
 * (`no-disponible`): ninguno de los dos abre nada, pero lo segundo se arregla reintentando y no entrando otra vez.
 */
export async function cuentaRegistrada(cliente: SupabaseClient, token: string, conSuscripcion: boolean): Promise<CuentaRegistrada | "sin-sesion" | "no-disponible"> {
  try {
    const { data, error } = await cliente.auth.getUser(token);
    if (error) {
      const estado = error.status ?? 0;
      return estado >= 400 && estado < 500 && estado !== 408 && estado !== 429 ? "sin-sesion" : "no-disponible";
    }
    if (!data.user || data.user.is_anonymous === true) return "sin-sesion";
    const email = data.user.email ?? null;
    if (!conSuscripcion) return { usuario: { email, subscriptionStatus: null } };
    const fila = await Promise.resolve(cliente.from("subscription_status").select("status").eq("user_id", data.user.id).maybeSingle()).catch(() => null);
    if (!fila || fila.error) return { usuario: null };
    return { usuario: { email, subscriptionStatus: typeof fila.data?.status === "string" ? fila.data.status : null } };
  } catch {
    return "no-disponible";
  }
}

/** El audio solo consulta la suscripción si su modo de acceso la pide. */
export function audioPideSuscripcion(): boolean {
  return (process.env.AUDIO_ACCESO ?? "").trim().toLowerCase() === "suscripcion";
}
