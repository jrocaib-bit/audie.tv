import { useEffect } from "react";
import { Image } from "react-native";
import { obraDeEpisodio, obraWebp } from "../../../../packages/content/src/obras-visibles";
import { urisAPrecargar } from "./precarga-obras";

/** Lo ya encargado en esta sesión. Si una precarga falla se quita y se puede volver a pedir. */
const pedidas = new Set<string>();

export function srcDeEpisodio(id: string | null | undefined): string {
  const obra = id ? obraDeEpisodio(id) : null;
  return obra ? obraWebp(obra) : "";
}

/** Precarga en la caché de imágenes la obra actual y la de sus vecinos, así el carrusel y el mini no esperan. */
export function usePrecargaObras(srcs: readonly (string | null | undefined)[]): void {
  const clave = srcs.join("|");
  useEffect(() => {
    for (const uri of urisAPrecargar(srcs, pedidas)) {
      pedidas.add(uri);
      Image.prefetch(uri).catch(() => pedidas.delete(uri));
    }
    // La clave resume la lista: solo se repite si cambian las obras.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
}
