import { diaEnMadrid, fechaLecturaValida } from "@audite/domain";
import { datosLecturas } from "@/lib/lecturas/almacen";
import { idiomaDePeticion, respuestaLectura } from "@/lib/lecturas/respuesta";
import { servirDia } from "@/lib/lecturas/servir";
import { textoActivo } from "@/lib/texto/acceso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lecturas de la misa de un día: `?fecha=AAAA-MM-DD`. Sin fecha, el día de hoy en España.
 * Siempre devuelve celebración y citas. El texto, con cualquier cuenta registrada; sin ella, solo el de episodios
 * gratuitos. De la dirección se leen `fecha` y `lang` y nada más: los pasajes salen siempre de content/lecturas.
 */
export async function GET(request: Request) {
  if (!textoActivo()) return respuestaLectura(404, { error: "no-encontrado" });
  const fecha = new URL(request.url).searchParams.get("fecha") ?? diaEnMadrid(new Date());
  if (!fechaLecturaValida(fecha)) return respuestaLectura(400, { error: "fecha-invalida" });
  const lecturas = await datosLecturas();
  if (!lecturas) return respuestaLectura(503, { error: "no-disponible" });
  const dia = lecturas.dias.get(fecha);
  if (!dia) return respuestaLectura(404, { error: "fecha-sin-lecturas", desde: lecturas.datos.desde, hasta: lecturas.datos.hasta });
  return respuestaLectura(200, await servirDia(request, dia, lecturas.datos, idiomaDePeticion(request)));
}
