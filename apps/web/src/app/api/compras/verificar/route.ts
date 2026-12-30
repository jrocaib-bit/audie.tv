import type { SupabaseClient } from "@supabase/supabase-js";
import { AlmacenCaido, SuscripcionAjena, guardarNovedad } from "@/lib/compras/almacen";
import { ErrorApple, clientesApi, consultarTransaccion, verificarTransaccion, type CodigoErrorApple, type Entorno, type TransaccionApple } from "@/lib/compras/apple";
import { esPremium } from "@/lib/es-premium";
import { clienteServicio, tokenDePeticion } from "@/lib/sesion-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Comprobar los certificados con Apple puede tardar.
export const maxDuration = 60;

const ESTADO: Record<CodigoErrorApple, number> = { firma: 400, app: 400, producto: 400, "no-encontrada": 404, "sin-config": 503, "no-disponible": 503 };
const MAX_JWS = 20_000;
/** Un JWS más viejo se vuelve a pedir a Apple, si hay clave: puede haberse reembolsado después de firmarlo. */
const JWS_RECIENTE_MS = 24 * 60 * 60 * 1000;

type Peticion = { jws: string | null; id: string | null; entorno: Entorno };

function respuesta(estado: number, cuerpo: Record<string, unknown>): Response {
  return Response.json(cuerpo, { status: estado, headers: { "Cache-Control": "no-store" } });
}

async function leerPeticion(request: Request): Promise<Peticion | null> {
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return null;
  }
  if (!cuerpo || typeof cuerpo !== "object") return null;
  const { signedTransactionInfo: jws, transactionId: id, entorno } = cuerpo as Record<string, unknown>;
  if (jws != null && (typeof jws !== "string" || jws.length > MAX_JWS)) return null;
  // El identificador acaba en la dirección que se pide a Apple: solo cifras.
  if (id != null && (typeof id !== "string" || !/^\d{1,32}$/.test(id))) return null;
  if (!jws && !id) return null;
  return { jws: (jws as string) || null, id: (id as string) || null, entorno: entorno === "Sandbox" ? "Sandbox" : "Production" };
}

/** Cuenta registrada del token. Un fallo del servicio de cuentas no es lo mismo que un token que no vale. */
async function cuentaDe(cliente: SupabaseClient, token: string): Promise<string | "sin-sesion" | "no-disponible"> {
  try {
    const { data, error } = await cliente.auth.getUser(token);
    if (error && (!error.status || error.status >= 500 || error.status === 429)) return "no-disponible";
    if (error || !data.user || data.user.is_anonymous === true) return "sin-sesion";
    return data.user.id;
  } catch {
    return "no-disponible";
  }
}

async function transaccionDe({ jws, id, entorno }: Peticion): Promise<TransaccionApple> {
  if (!jws) return consultarTransaccion(id!, entorno);
  const recibida = await verificarTransaccion(jws);
  if (Date.now() - recibida.firmada < JWS_RECIENTE_MS || !clientesApi()) return recibida;
  return consultarTransaccion(recibida.id, recibida.entorno).catch(() => recibida);
}

/** La app envía aquí cada compra o restauración de StoreKit 2. Solo un 200 le permite darla por terminada. */
export async function POST(request: Request): Promise<Response> {
  const token = tokenDePeticion(request);
  if (!token) return respuesta(401, { error: "sin-sesion" });
  const cliente = clienteServicio();
  if (!cliente) return respuesta(503, { error: "no-disponible" });
  const userId = await cuentaDe(cliente, token);
  if (userId === "sin-sesion") return respuesta(401, { error: "sin-sesion" });
  if (userId === "no-disponible") return respuesta(503, { error: "no-disponible" });
  const peticion = await leerPeticion(request);
  if (!peticion) return respuesta(400, { error: "peticion" });

  try {
    const transaccion = await transaccionDe(peticion);
    if (transaccion.cuenta && transaccion.cuenta !== userId.toLowerCase()) return respuesta(403, { error: "otra-cuenta" });
    // El JWS demuestra que quien lo envía tiene la compra. Un número suelto no: sin cuenta firmada, cualquiera podría probar números.
    if (!peticion.jws && !transaccion.cuenta) return respuesta(403, { error: "sin-prueba" });
    const fila = await guardarNovedad(cliente, userId, { transaccion });
    const activo = esPremium(fila);
    return respuesta(200, {
      activo,
      estado: activo ? "active" : "inactive",
      producto: fila.product_id,
      expira: fila.expires_at,
      entorno: fila.environment,
    });
  } catch (error) {
    if (error instanceof ErrorApple) return respuesta(ESTADO[error.codigo], { error: error.codigo });
    if (error instanceof SuscripcionAjena) return respuesta(409, { error: "suscripcion-de-otra-cuenta" });
    if (!(error instanceof AlmacenCaido)) throw error;
    console.error("[compras] no se ha podido guardar la suscripción", error.message);
    return respuesta(503, { error: "no-disponible" });
  }
}
