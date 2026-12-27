import { supabaseWeb } from "@/lib/auth-web";
import { mockDeBusqueda } from "@/lib/texto/simulacion";

/** Pide texto a la API con la misma sesión que el audio. Un cuerpo que no es JSON llega como null. */
export async function pedirTexto(ruta: string): Promise<{ estado: number; cuerpo: unknown }> {
  const headers = new Headers();
  const sesion = await supabaseWeb()?.auth.getSession();
  const token = sesion?.data.session?.access_token;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const mock = mockDeBusqueda(window.location.search, process.env.NODE_ENV);
  if (mock) headers.set("x-texto-mock", mock);
  const respuesta = await fetch(ruta, { headers, cache: "no-store" });
  return { estado: respuesta.status, cuerpo: await respuesta.json().catch(() => null) };
}
