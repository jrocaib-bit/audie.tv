import { filaPreferenciaCorreo, type PropsDe } from "@audite/domain";

/** Margen para considerar «alta nueva» un inicio de sesión: el primero ocurre a la vez que se crea o confirma la cuenta. */
export const MARGEN_ALTA_MS = 60_000;

export type UsuarioCallback = {
  id: string;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  app_metadata?: { provider?: string };
};

type ErrorAuth = { message?: string } | null;
type RespuestaSesion = { data: { session: { user: UsuarioCallback } | null }; error: ErrorAuth };

export type ClienteCallback = {
  auth: {
    exchangeCodeForSession(code: string): Promise<RespuestaSesion>;
    getSession(): Promise<RespuestaSesion>;
  };
  from(tabla: "email_preferencias"): { upsert(fila: ReturnType<typeof filaPreferenciaCorreo>): PromiseLike<{ error: ErrorAuth }> };
};

type MedirAlta = {
  (nombre: "signup_completed", propiedades: PropsDe["signup_completed"]): void;
  (nombre: "signup_confirmed", propiedades: PropsDe["signup_confirmed"]): void;
};

function cerca(a: string | null | undefined, b: string | null | undefined, margen: number): boolean {
  const x = a ? Date.parse(a) : Number.NaN;
  const y = b ? Date.parse(b) : Number.NaN;
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < margen;
}

/**
 * Cuenta nueva: el último inicio de sesión coincide (±60 s) con la creación de la cuenta (OAuth) o con su
 * primera confirmación (magic link: la cuenta se crea al pedir el enlace y se confirma al abrirlo).
 * Un inicio de sesión recurrente tiene `created_at` y la confirmación muy anteriores: no es alta.
 */
export function esAltaNueva(usuario: UsuarioCallback, margen = MARGEN_ALTA_MS): boolean {
  const confirmacion = usuario.email_confirmed_at ?? usuario.confirmed_at ?? null;
  return cerca(usuario.last_sign_in_at, usuario.created_at, margen) || cerca(usuario.last_sign_in_at, confirmacion, margen);
}

/** `signup_completed` y `signup_confirmed` solo para altas nuevas. Pura: devuelve si ha medido. */
export function medirAltaSiNueva(usuario: UsuarioCallback, idioma: string, medir: MedirAlta): boolean {
  if (!esAltaNueva(usuario)) return false;
  const proveedor = usuario.app_metadata?.provider;
  const metodo = proveedor === "apple" || proveedor === "google" ? proveedor : "correo";
  const cta = metodo === "apple" ? "alta_apple" : metodo === "google" ? "alta_google" : "alta_magic_link";
  medir("signup_completed", { proveedor: metodo });
  medir("signup_confirmed", { form_id: "alta_entrar", cta_id: cta, ubicacion: "callback", idioma, plataforma: "web", metodo });
  return true;
}

/**
 * Sesión válida tras volver de entrar. Si `exchangeCodeForSession` falla (p. ej. porque `detectSessionInUrl`
 * ya canjeó el código al iniciar el cliente) solo vale la sesión que confirme `getSession`; si tampoco hay, null.
 */
async function sesionValida(remoto: ClienteCallback, code: string | null): Promise<UsuarioCallback | null> {
  if (code) {
    const { data, error } = await remoto.auth.exchangeCodeForSession(code);
    if (!error && data.session?.user) return data.session.user;
    if (error) console.warn("[auth] exchangeCodeForSession", error.message ?? "error");
  }
  const { data, error } = await remoto.auth.getSession();
  if (error || !data.session?.user) return null;
  return data.session.user;
}

/** Flujo del callback sin navegación: valida la sesión, mide solo altas nuevas y guarda la preferencia de correo. */
export async function completarCallback(remoto: ClienteCallback | null, code: string | null, opciones: { consentimiento: boolean; idioma: string; medir: MedirAlta }): Promise<{ sesion: boolean; altaNueva: boolean }> {
  if (!remoto) return { sesion: false, altaNueva: false };
  const usuario = await sesionValida(remoto, code);
  if (!usuario) return { sesion: false, altaNueva: false };
  const altaNueva = medirAltaSiNueva(usuario, opciones.idioma, opciones.medir);
  const { error } = await remoto.from("email_preferencias").upsert(filaPreferenciaCorreo(usuario.id, opciones.consentimiento));
  if (error) console.warn("[auth] email_preferencias: no se pudo guardar la preferencia de correo", error.message ?? "error");
  return { sesion: true, altaNueva };
}
