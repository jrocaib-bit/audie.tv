/**
 * Lectura a la que se vuelve al entrar en la cuenta. Se guarda en el dispositivo porque el enlace del correo puede abrir
 * la app desde cero. Pasa por la misma validación que la web (`rutaInternaSegura`), al guardar y al leer.
 */
import { rutaInternaSegura, rutaLugarLectura, type LugarLectura } from "@audite/domain";

type Almacen = { getItem(clave: string): Promise<string | null>; setItem(clave: string, valor: string): Promise<void>; removeItem(clave: string): Promise<void> };

export const CLAVE_VUELTA = "audite.entrar.next.v1";

export type RutaLecturasApp = `/lecturas?fecha=${string}`;

/** Ruta de la app de una ruta de lecturas de la web: la misma sin el idioma, que en la app es un ajuste. */
export function rutaAppDeVuelta(valor: unknown): RutaLecturasApp | null {
  const ruta = rutaInternaSegura(valor)?.slice(3);
  return ruta?.startsWith("/lecturas?fecha=") ? (ruta as RutaLecturasApp) : null;
}

export async function guardarVuelta(almacen: Almacen, lugar: LugarLectura): Promise<void> {
  const ruta = rutaInternaSegura(rutaLugarLectura("es", lugar));
  await (ruta ? almacen.setItem(CLAVE_VUELTA, ruta) : almacen.removeItem(CLAVE_VUELTA)).catch(() => undefined);
}

export async function olvidarVuelta(almacen: Almacen): Promise<void> {
  await almacen.removeItem(CLAVE_VUELTA).catch(() => undefined);
}

/** La devuelve una sola vez. */
export async function tomarVuelta(almacen: Almacen): Promise<RutaLecturasApp | null> {
  const valor = await almacen.getItem(CLAVE_VUELTA).catch(() => null);
  if (valor !== null) await olvidarVuelta(almacen);
  return rutaAppDeVuelta(valor);
}
