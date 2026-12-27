/** Cabeceras comunes de las rutas de lectura. Nada de esto se guarda en cachés compartidas. */
export function respuestaLectura(estado: number, cuerpo: unknown): Response {
  return Response.json(cuerpo, {
    status: estado,
    headers: estado === 200 ? { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } : { "Cache-Control": "no-store" },
  });
}

export function idiomaDePeticion(request: Request): "es" | "en" {
  return new URL(request.url).searchParams.get("lang") === "en" ? "en" : "es";
}
