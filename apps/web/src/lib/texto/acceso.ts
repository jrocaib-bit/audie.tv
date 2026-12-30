/**
 * Quién puede leer el texto. SOLO SERVIDOR.
 *
 * TEXTO_BIBLICO_ACTIVO=1 enciende la función. Sin él, la ruta responde 404 y la web no pinta el panel.
 * TEXTO_ACCESO:
 *   - como-audio (por defecto): mismas reglas que el audio del episodio (`puedeEscuchar`). Quien puede escuchar, puede leer.
 *     Con AUDIO_ACCESO=internos, eso es la lista interna o `subscription_status = active`.
 *   - suscripcion: solo `subscription_status = active`.
 *   - abierto: sin comprobación. Solo para pruebas.
 *
 * Las lecturas de la misa son la excepción: con cualquier cuenta registrada se leen gratis (`crearDecisorLecturas`).
 */
import "server-only";
import { audioSegunLecturas, esAudioGratis, puedeEscuchar, type UsuarioAudio } from "@/lib/audio-acceso";
import { audioPideSuscripcion, clienteServicio, cuentaRegistrada, suscripcionParaAudio, tokenDePeticion, usuarioDeToken, type CuentaRegistrada } from "@/lib/sesion-servidor";

export type ModoAccesoTexto = "como-audio" | "suscripcion" | "abierto";
export type DecisionTexto = { permitido: true } | { permitido: false; estado: 401 | 403 | 503; error: string };

export function textoActivo(): boolean {
  return process.env.TEXTO_BIBLICO_ACTIVO?.trim() === "1";
}

export function modoAccesoTexto(): ModoAccesoTexto {
  const valor = (process.env.TEXTO_ACCESO ?? "").trim().toLowerCase();
  return valor === "suscripcion" || valor === "abierto" ? valor : "como-audio";
}

/**
 * Usuario simulado para probar estados sin crear cuentas. Solo con NODE_ENV distinto de production.
 * `gratis`: cuenta sin suscripción. `premium`: suscripción activa.
 */
export function usuarioSimulado(request: Request): UsuarioAudio | null {
  if (process.env.NODE_ENV === "production") return null;
  const valor = new URL(request.url).searchParams.get("mock") ?? request.headers.get("x-texto-mock");
  if (valor === "gratis") return { email: null, subscriptionStatus: null };
  if (valor === "premium") return { email: null, subscriptionStatus: "active" };
  return null;
}

function negado(estado: 401 | 403 | 503, error: string): DecisionTexto {
  return { permitido: false, estado, error };
}

async function usuarioReal(request: Request, pideSuscripcion: (usuario: UsuarioAudio) => boolean): Promise<UsuarioAudio | DecisionTexto> {
  const token = tokenDePeticion(request);
  if (!token) return negado(401, "sin-sesion");
  const cliente = clienteServicio();
  if (!cliente) return negado(503, "no-disponible");
  const usuario = await usuarioDeToken(cliente, token, pideSuscripcion);
  return usuario ?? negado(401, "sin-sesion");
}

function esDecision(valor: UsuarioAudio | DecisionTexto): valor is DecisionTexto {
  return "permitido" in valor;
}

/**
 * Decisor para varios episodios de una misma petición. Las reglas son las de siempre, pero la cuenta se consulta
 * una sola vez aunque el día tenga muchas lecturas.
 */
export function crearDecisor(request: Request): (id: string) => Promise<DecisionTexto> {
  const modo = modoAccesoTexto();
  const pideSuscripcion = modo === "suscripcion" ? () => true : suscripcionParaAudio;
  let cuenta: Promise<UsuarioAudio | DecisionTexto> | null = null;
  return async (id) => {
    if (modo === "abierto") return { permitido: true };
    if (modo === "como-audio" && esAudioGratis(id, process.env.AUDIO_GRATIS)) return { permitido: true };
    cuenta ??= Promise.resolve(usuarioSimulado(request) ?? usuarioReal(request, pideSuscripcion));
    const obtenido = await cuenta;
    if (esDecision(obtenido)) return obtenido;
    if (modo === "suscripcion") {
      return obtenido.subscriptionStatus === "active" ? { permitido: true } : negado(403, "sin-permiso");
    }
    return puedeEscuchar(obtenido, process.env.AUDIO_ACCESO, process.env.AUDIO_EMAILS_PERMITIDOS) ? { permitido: true } : negado(403, "sin-permiso");
  };
}

async function cuentaDeLecturas(request: Request): Promise<CuentaRegistrada | DecisionTexto> {
  const simulado = usuarioSimulado(request);
  if (simulado) return { usuario: simulado };
  const token = tokenDePeticion(request);
  if (!token) return negado(401, "sin-sesion");
  const cliente = clienteServicio();
  if (!cliente) return negado(503, "no-disponible");
  const cuenta = await cuentaRegistrada(cliente, token, audioPideSuscripcion());
  if (cuenta === "sin-sesion") return negado(401, "sin-sesion");
  return cuenta === "no-disponible" ? negado(503, "no-disponible") : cuenta;
}

export type DecisorLecturas = {
  /** Texto: abierto con cuenta registrada, sea cual sea TEXTO_ACCESO o AUDIO_ACCESO. Sin ella, lo gratuito de siempre. */
  texto: (id: string) => Promise<DecisionTexto>;
  /**
   * Audio: false si se le marca como cerrado a esta cuenta. Null si no se ha podido saber. Solo informa, no abre nada.
   * Con AUDIO_ACCESO=internos no cuenta la suscripción, aunque /api/audio sí la acepte (`audioSegunLecturas`).
   */
  audio: (id: string) => Promise<boolean | null>;
};

/** Decisor de las lecturas de la misa. Solo para /api/lecturas: los capítulos y los episodios usan `crearDecisor`. */
export function crearDecisorLecturas(request: Request): DecisorLecturas {
  const modo = modoAccesoTexto();
  let pedida: Promise<CuentaRegistrada | DecisionTexto> | null = null;
  const cuenta = () => (pedida ??= cuentaDeLecturas(request));
  return {
    async texto(id) {
      if (modo === "abierto") return { permitido: true };
      if (modo === "como-audio" && esAudioGratis(id, process.env.AUDIO_GRATIS)) return { permitido: true };
      const obtenida = await cuenta();
      return "permitido" in obtenida ? obtenida : { permitido: true };
    },
    async audio(id) {
      if (esAudioGratis(id, process.env.AUDIO_GRATIS)) return true;
      const obtenida = await cuenta();
      if ("permitido" in obtenida) return !obtenida.permitido && obtenida.estado === 503 ? null : false;
      return obtenida.usuario ? audioSegunLecturas(obtenida.usuario, process.env.AUDIO_ACCESO, process.env.AUDIO_EMAILS_PERMITIDOS) : null;
    },
  };
}

export async function decidirAcceso(request: Request, id: string): Promise<DecisionTexto> {
  return crearDecisor(request)(id);
}

/** Acceso a un texto que ocupa varios episodios: hacen falta todos. Devuelve la primera negativa. */
export async function decidirTodos(decidir: (id: string) => Promise<DecisionTexto>, ids: readonly string[]): Promise<DecisionTexto> {
  if (ids.length === 0) return negado(403, "sin-permiso");
  for (const id of ids) {
    const decision = await decidir(id);
    if (!decision.permitido) return decision;
  }
  return { permitido: true };
}
