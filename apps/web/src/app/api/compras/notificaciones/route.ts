import type { SupabaseClient } from "@supabase/supabase-js";
import { AlmacenCaido, SuscripcionAjena, filaDeSuscripcion, filaDeUsuario, guardarNovedad } from "@/lib/compras/almacen";
import { ErrorApple, verificarNotificacion, type NotificacionApple, type TransaccionApple } from "@/lib/compras/apple";
import type { Novedad } from "@/lib/compras/derecho";
import { clienteServicio } from "@/lib/sesion-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_AVISO = 100_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const VIGENCIA = new Set(["SUBSCRIBED", "DID_RENEW", "OFFER_REDEEMED", "RENEWAL_EXTENDED", "REFUND_REVERSED", "DID_CHANGE_RENEWAL_PREF", "DID_CHANGE_RENEWAL_STATUS", "DID_FAIL_TO_RENEW"]);
const FIN = new Set(["EXPIRED", "GRACE_PERIOD_EXPIRED"]);
const REVOCACION = new Set(["REFUND", "REVOKE"]);

function respuesta(estado: number, cuerpo: Record<string, unknown>): Response {
  return Response.json(cuerpo, { status: estado, headers: { "Cache-Control": "no-store" } });
}

/** Lo que el aviso cambia, o null si no afecta al acceso. */
function novedadDe(aviso: NotificacionApple): Novedad | null {
  if (!aviso.transaccion) return null;
  const base: Novedad = { transaccion: aviso.transaccion, autoRenovar: aviso.autoRenovar };
  if (REVOCACION.has(aviso.tipo)) return { ...base, revocada: aviso.transaccion.revocada ?? aviso.firmada };
  if (FIN.has(aviso.tipo)) return { ...base, terminada: true };
  if (!VIGENCIA.has(aviso.tipo)) return null;
  const enGracia = aviso.tipo === "DID_FAIL_TO_RENEW" && aviso.subtipo === "GRACE_PERIOD" && aviso.gracia !== null && aviso.gracia > Date.now();
  return enGracia ? { ...base, gracia: aviso.gracia } : base;
}

async function usuarioDe(cliente: SupabaseClient, transaccion: TransaccionApple): Promise<string | null> {
  const porCuenta = transaccion.cuenta && UUID.test(transaccion.cuenta) ? await filaDeUsuario(cliente, transaccion.cuenta) : null;
  return (porCuenta ?? (await filaDeSuscripcion(cliente, transaccion.original)))?.user_id ?? null;
}

/**
 * App Store Server Notifications V2. Apple reintenta todo lo que no sea 2xx: se responde 200 a lo que no nos toca y
 * 503 solo cuando reintentar puede arreglarlo.
 */
export async function POST(request: Request): Promise<Response> {
  let signedPayload: unknown;
  try {
    signedPayload = ((await request.json()) as { signedPayload?: unknown } | null)?.signedPayload;
  } catch {
    signedPayload = null;
  }
  if (typeof signedPayload !== "string" || !signedPayload || signedPayload.length > MAX_AVISO) return respuesta(400, { error: "peticion" });

  try {
    const aviso = await verificarNotificacion(signedPayload);
    if (aviso.tipo === "TEST") return respuesta(200, { ok: true, tipo: "TEST" });
    const ignorada = () => respuesta(200, { ok: true, ignorada: true });
    const novedad = novedadDe(aviso);
    if (!novedad) return ignorada();
    const cliente = clienteServicio();
    if (!cliente) return respuesta(503, { error: "no-disponible" });
    const userId = await usuarioDe(cliente, novedad.transaccion);
    if (!userId) return ignorada();
    try {
      await guardarNovedad(cliente, userId, novedad);
    } catch (error) {
      if (!(error instanceof SuscripcionAjena)) throw error;
      // La compra dice una cuenta y la suscripción ya está en otra. Reintentar no lo arregla.
      console.warn("[compras] aviso de una suscripción que ya abre otra cuenta", aviso.tipo);
      return ignorada();
    }
    return respuesta(200, { ok: true, tipo: aviso.tipo });
  } catch (error) {
    if (error instanceof ErrorApple) return respuesta(error.codigo === "no-disponible" ? 503 : 400, { error: error.codigo });
    if (!(error instanceof AlmacenCaido)) throw error;
    console.error("[compras] no se ha podido guardar el aviso", error.message);
    return respuesta(503, { error: "no-disponible" });
  }
}
