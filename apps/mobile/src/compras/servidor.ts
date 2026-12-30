import type { ErrorCompra } from "./eventos";

export type Verificacion = { ok: true; activo: boolean; producto: string | null } | { ok: false; error: ErrorCompra };

export type PeticionCompra = { jws: string | null; transactionId: string; entorno: "Production" | "Sandbox" | null };

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;

const ESPERA_MS = 45_000;

function errorDeEstado(estado: number): ErrorCompra {
  if (estado === 401) return "sin-sesion";
  if (estado === 403 || estado === 409) return "otra-cuenta";
  if (estado === 400 || estado === 404) return "rechazada";
  return "servidor";
}

/** Envía la transacción firmada por Apple al servidor, que es quien activa el acceso. Nunca lanza. */
export async function verificarEnServidor(compra: PeticionCompra, opciones: { base: string; token: string | null; fetch: FetchLike }): Promise<Verificacion> {
  if (!opciones.token) return { ok: false, error: "sin-sesion" };
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
  try {
    const respuesta = await opciones.fetch(`${opciones.base}/api/compras/verificar`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opciones.token}`, "content-type": "application/json" },
      body: JSON.stringify({ signedTransactionInfo: compra.jws ?? undefined, transactionId: compra.transactionId, entorno: compra.entorno ?? undefined }),
      signal: corte.signal,
    });
    if (respuesta.status !== 200) return { ok: false, error: errorDeEstado(respuesta.status) };
    const dato = (await respuesta.json().catch(() => null)) as { activo?: unknown; producto?: unknown } | null;
    if (typeof dato?.activo !== "boolean") return { ok: false, error: "servidor" };
    return { ok: true, activo: dato.activo, producto: typeof dato.producto === "string" ? dato.producto : null };
  } catch {
    return { ok: false, error: "red" };
  } finally {
    clearTimeout(reloj);
  }
}
