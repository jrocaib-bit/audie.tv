import { createHash, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clienteServicio } from "@/lib/sesion-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** El código solo tiene 6 cifras: sin este tope se podría adivinar probando. */
const INTENTOS_HORA = 20;

function respuesta(estado: number, cuerpo: Record<string, unknown>): Response {
  return Response.json(cuerpo, { status: estado, headers: { "Cache-Control": "no-store" } });
}

/** Tiempo constante también con longitudes distintas: se comparan los resúmenes. */
function iguales(a: string, b: string): boolean {
  const resumen = (texto: string) => createHash("sha256").update(texto).digest();
  return timingSafeEqual(resumen(a), resumen(b));
}

/** Hace falta la función `consumir_limite` en la base de datos. Lanza si no se puede contar: entonces no se deja probar. */
async function quedanIntentos(cliente: SupabaseClient): Promise<boolean> {
  const inicio = new Date();
  inicio.setMinutes(0, 0, 0);
  const { data, error } = await cliente.rpc("consumir_limite", { p_clave: "revision", p_periodo: "hora", p_inicio: inicio.toISOString(), p_tope: INTENTOS_HORA });
  if (error) throw new Error(error.message);
  return data === true;
}

/**
 * Entrada del equipo de revisión de Apple, que no puede leer el correo con el código. Solo existe mientras estén
 * definidas APPLE_REVIEW_EMAIL y APPLE_REVIEW_CODE, y solo para esa cuenta. Para cualquier otro correo, 404.
 */
export async function POST(request: Request): Promise<Response> {
  const correo = process.env.APPLE_REVIEW_EMAIL?.trim().toLowerCase() ?? "";
  const clave = process.env.APPLE_REVIEW_CODE?.trim() ?? "";
  const noExiste = () => respuesta(404, { error: "no-encontrado" });
  if (!correo || !/^\d{6}$/.test(clave)) return noExiste();

  let cuerpo: Record<string, unknown> | null;
  try {
    cuerpo = (await request.json()) as Record<string, unknown> | null;
  } catch {
    return noExiste();
  }
  const { email, paso, codigo } = cuerpo ?? {};
  if (typeof email !== "string" || !iguales(email.trim().toLowerCase(), correo)) return noExiste();
  if (paso === "iniciar") return respuesta(200, { ok: true, revision: true });
  if (typeof codigo !== "string") return respuesta(401, { error: "codigo" });

  const cliente = clienteServicio();
  if (!cliente) return respuesta(503, { error: "no-disponible" });
  try {
    if (!(await quedanIntentos(cliente))) return respuesta(429, { error: "limite" });
    if (!iguales(codigo.trim(), clave)) return respuesta(401, { error: "codigo" });
    const { data, error } = await cliente.auth.admin.generateLink({ type: "magiclink", email: correo });
    if (error || !data.properties?.hashed_token) return respuesta(503, { error: "no-disponible" });
    return respuesta(200, { tokenHash: data.properties.hashed_token });
  } catch (error) {
    console.error("[revision] no disponible", error instanceof Error ? error.message : "");
    return respuesta(503, { error: "no-disponible" });
  }
}
