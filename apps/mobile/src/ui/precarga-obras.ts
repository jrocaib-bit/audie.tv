import { obraEnBundle, uriDeObra } from "../entorno";

/**
 * Direcciones de obra que aún no se han pedido. Las del bundle no se piden (ya están en el binario),
 * se quitan vacíos y repetidos. `pedidas` guarda lo ya encargado para no pedirlo dos veces.
 */
export function urisAPrecargar(srcs: readonly (string | null | undefined)[], pedidas: ReadonlySet<string>, base?: string): string[] {
  const fuera: string[] = [];
  for (const src of srcs) {
    if (!src || obraEnBundle(src)) continue;
    const uri = uriDeObra(src, base);
    if (pedidas.has(uri) || fuera.includes(uri)) continue;
    fuera.push(uri);
  }
  return fuera;
}
