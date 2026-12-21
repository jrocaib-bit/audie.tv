import type { EstadoInscripcionReto } from "@audite/domain";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseWeb } from "@/lib/auth-web";

type ClienteInscripcion = Pick<SupabaseClient, "auth" | "from">;

/**
 * Sin sesión → `sin-sesion`. Con sesión, `inscrito` si ya hay alguna fila suya en `reto_progreso` para el reto
 * (RLS: solo ve las propias); si no, `pendiente`. Si la lectura falla se trata como `pendiente`: el upsert de
 * `dia = 0` ignora duplicados, así que como mucho se emite una vez de más.
 */
export async function estadoInscripcionReto(retoId: string, remoto: ClienteInscripcion | null = supabaseWeb()): Promise<EstadoInscripcionReto> {
  if (!remoto) return "sin-sesion";
  try {
    const { data } = await remoto.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return "sin-sesion";
    const { data: filas, error } = await remoto.from("reto_progreso").select("dia").eq("user_id", userId).eq("reto_id", retoId).limit(1);
    if (error) return "pendiente";
    return filas && filas.length > 0 ? "inscrito" : "pendiente";
  } catch {
    return "sin-sesion";
  }
}
