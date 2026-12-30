import { createClient } from "@supabase/supabase-js";
import { COLUMNAS_PREMIUM, esPremium, type EstadoSuscripcion } from "@/lib/es-premium";
import { adelantoSala, resolverRecorrido } from "@/lib/sala-recorridos";
import { reportajePremium } from "@/lib/sala-reportaje";
import { esObraSalaAbierta } from "@/lib/sala-abiertas";
import type { RespuestaSala } from "@/lib/sala-cuenta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respuesta(estado: number, cuerpo: unknown) {
  return Response.json(cuerpo, { status: estado, headers: { "Cache-Control": "no-store" } });
}

/**
 * La sala en tres estados, con tres obras abiertas para todos (lista en `sala-abiertas`).
 * En el resto: sin sesión / token inválido / cuenta gratuita, solo el adelanto (apertura).
 * El recorrido completo (pasos y cierre) solo con token verificado Y `esPremium`, o si la obra está en esa lista.
 */

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "es";
  const apertura = adelantoSala(id, lang);
  if (!apertura) return respuesta(404, { error: "no-encontrado" });
  const adelanto = (acceso: "sin-sesion" | "gratuito"): Response => respuesta(200, { acceso, apertura } satisfies RespuestaSala);
  const completo = (acceso: "premium" | "abierta" = "premium"): Response => {
    const r = resolverRecorrido(id, lang)!;
    // Radios de la máscara y comparativa: solo en el relato completo, nunca en el adelanto.
    const { radios, comparativa } = reportajePremium(id, lang);
    const pasos = r.pasos.map((p, i) => (radios[i] ? { ...p, radio: radios[i] } : p));
    return respuesta(200, { acceso, ...r, pasos, ...(comparativa ? { comparativa } : {}) } satisfies RespuestaSala);
  };

  // Tres ejemplos configurables: recorrido completo para todos. El corte del resto no cambia.
  if (esObraSalaAbierta(id)) return completo("abierta");

  // Solo fuera de producción: capturas locales con `sesionMock` (no hay token real). En producción se ignora.
  if (process.env.NODE_ENV !== "production") {
    const mock = request.headers.get("x-sala-mock");
    if (mock === "sin") return adelanto("sin-sesion");
    if (mock === "gratis") return adelanto("gratuito");
    if (mock === "premium" || mock === "con" || mock === "1") return completo();
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
  if (!token) return adelanto("sin-sesion");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anon) return respuesta(503, { error: "no-disponible" });
  const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
  let userId: string | null = null;
  try {
    const sesion = await createClient(url, anon, opciones).auth.getUser(token);
    userId = !sesion.error && sesion.data.user ? sesion.data.user.id : null;
  } catch {
    userId = null;
  }
  if (!userId) return adelanto("sin-sesion");

  // Misma lectura que la ruta de audio (service role, SOLO estado y vigencia de la fila del propio usuario).
  // Sin clave de servicio o ante cualquier error: sin estado → no premium.
  let estado: EstadoSuscripcion | null = null;
  const servicio = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (servicio) {
    try {
      const fila = await createClient(url, servicio, opciones).from("subscription_status").select(COLUMNAS_PREMIUM).eq("user_id", userId).maybeSingle();
      estado = fila.error ? null : (fila.data as EstadoSuscripcion | null);
    } catch {
      estado = null;
    }
  }
  return esPremium(estado) ? completo() : adelanto("gratuito");
}
