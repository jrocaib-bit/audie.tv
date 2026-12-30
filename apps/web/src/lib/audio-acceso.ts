import { RETOS } from "@/lib/retos";

/** `anonima`: cuenta anónima de Supabase, sin registro. */
export type UsuarioAudio = { email: string | null; subscriptionStatus: string | null; anonima?: boolean };

export function idsDeAdviento(): Set<string> {
  const reto = RETOS.find((item) => item.id === "adviento-isaias");
  return new Set(reto?.pasos.flatMap((paso) => (paso.episodio ? [paso.episodio] : [])) ?? []);
}

export function idsGratis(valor: string | undefined): Set<string> {
  return new Set((valor ?? "").split(",").map((id) => id.trim()).filter(Boolean));
}

export function esAudioGratis(id: string, valor: string | undefined): boolean {
  return idsGratis(valor).has(id) || idsDeAdviento().has(id);
}

function modoDeAudio(modo: string | undefined): string {
  return (modo ?? "").trim().toLowerCase();
}

function esInterno(usuario: UsuarioAudio, permitidos: string | undefined): boolean {
  const lista = new Set((permitidos ?? "").split(",").map((correo) => correo.trim().toLowerCase()).filter(Boolean));
  const email = usuario.email?.trim().toLowerCase() ?? "";
  return Boolean(email) && lista.has(email);
}

/**
 * Quién escucha lo que no es gratis, según AUDIO_ACCESO:
 *   - internos: correo en AUDIO_EMAILS_PERMITIDOS, o cuenta registrada con `subscription_status = active`.
 *   - suscripcion: solo `subscription_status = active`.
 *   - vacío o desconocido: nadie.
 */
export function puedeEscuchar(usuario: UsuarioAudio, modo: string | undefined, permitidos: string | undefined): boolean {
  const activa = usuario.subscriptionStatus === "active";
  const acceso = modoDeAudio(modo);
  if (acceso === "internos") return esInterno(usuario, permitidos) || (activa && !usuario.anonima);
  return acceso === "suscripcion" && activa;
}

/**
 * Si hay que leer la suscripción para decidir `puedeEscuchar`. A un interno no se le lee: si esa lectura falla,
 * no pierde el acceso.
 */
export function haceFaltaSuscripcion(usuario: UsuarioAudio, modo: string | undefined, permitidos: string | undefined): boolean {
  const acceso = modoDeAudio(modo);
  if (acceso === "internos") return !usuario.anonima && !esInterno(usuario, permitidos);
  return acceso === "suscripcion";
}

/**
 * Solo para el indicador informativo de las lecturas de la misa (`crearDecisorLecturas`). En `internos` mira la
 * lista y no la suscripción, así que a una cuenta Premium le marca como cerrado un audio que /api/audio sí le da.
 */
export function audioSegunLecturas(usuario: UsuarioAudio, modo: string | undefined, permitidos: string | undefined): boolean {
  return modoDeAudio(modo) === "internos" ? esInterno(usuario, permitidos) : puedeEscuchar(usuario, modo, permitidos);
}

export function destinoSiFalla(estado: number, lang: "es" | "en"): string | null {
  if (estado === 401) return `/${lang}/entrar`;
  if (estado === 403) return `/${lang}/membresia`;
  return null;
}
