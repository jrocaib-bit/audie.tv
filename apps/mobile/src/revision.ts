/**
 * Entrada del equipo de revisión de Apple, que no recibe el correo con el código. El servidor solo la reconoce mientras
 * tiene configurada esa cuenta; para cualquier otro correo responde 404 y todo sigue como siempre. Nunca lanza.
 */
type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;
type Opciones = { base: string; fetch: FetchLike };

/** Entrar no puede quedarse esperando a esta comprobación. */
const ESPERA_MS = 4000;

const admitidos = new Set<string>();
const normal = (email: string) => email.trim().toLowerCase();

async function pedir({ base, fetch }: Opciones, cuerpo: Record<string, string>): Promise<{ status: number; dato: unknown } | null> {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
  try {
    const respuesta = await fetch(`${base}/api/auth/revision`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo), signal: corte.signal });
    return { status: respuesta.status, dato: await respuesta.json().catch(() => null) };
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

/** True si es la cuenta de revisión: no hay que enviar el correo. */
export async function iniciarRevision(email: string, opciones: Opciones): Promise<boolean> {
  const respuesta = await pedir(opciones, { email: normal(email), paso: "iniciar" });
  const admitido = respuesta?.status === 200 && (respuesta.dato as { revision?: unknown } | null)?.revision === true;
  if (admitido) admitidos.add(normal(email));
  else admitidos.delete(normal(email));
  return admitido;
}

/** Token para entrar, o null si no es la cuenta de revisión o el código no vale. El código de los demás no sale de aquí. */
export async function confirmarRevision(email: string, codigo: string, opciones: Opciones): Promise<string | null> {
  if (!admitidos.has(normal(email))) return null;
  const respuesta = await pedir(opciones, { email: normal(email), codigo: codigo.trim() });
  const token = respuesta?.status === 200 ? (respuesta.dato as { tokenHash?: unknown } | null)?.tokenHash : null;
  return typeof token === "string" && token ? token : null;
}
