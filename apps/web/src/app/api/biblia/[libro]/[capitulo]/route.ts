import { estaSincronizado, referenciaCapitulo, type CapituloLectura } from "@audite/domain";
import { datosCapitulos } from "@/lib/lecturas/almacen";
import { idiomaDePeticion, respuestaLectura } from "@/lib/lecturas/respuesta";
import { lectorDeTextos, sinTextoEnIdioma, textosDe } from "@/lib/lecturas/servir";
import { crearDecisor, decidirTodos, textoActivo } from "@/lib/texto/acceso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Un capítulo entero, aunque sus versículos estén en dos episodios. Pide acceso a todos los que ocupa. */
export async function GET(request: Request, contexto: { params: Promise<{ libro: string; capitulo: string }> }) {
  if (!textoActivo()) return respuestaLectura(404, { error: "no-encontrado" });
  const { libro: libroId, capitulo: crudo } = await contexto.params;
  if (!/^[1-9]\d{0,2}$/.test(crudo)) return respuestaLectura(404, { error: "no-encontrado" });
  const datos = await datosCapitulos();
  if (!datos) return respuestaLectura(503, { error: "no-disponible" });
  const encontrado = datos.libros.find((item) => item.id === libroId);
  const codigo = encontrado?.sinTexto?.[crudo];
  const episodios = encontrado?.capitulos[crudo];
  if (!encontrado || (!codigo && !episodios)) return respuestaLectura(404, { error: "no-encontrado" });

  const idioma = idiomaDePeticion(request);
  const capitulo = Number(crudo);
  const libro = { id: encontrado.id, nombre: encontrado.nombre[idioma] };
  const ficha = { libro, capitulo, referencia: referenciaCapitulo(libro, capitulo, idioma) };
  if (!episodios) return respuestaLectura(404, { error: "sin-texto", ...ficha, motivo: { codigo, texto: datos.motivos[codigo ?? ""]?.[idioma] ?? codigo } });

  const leer = lectorDeTextos(idioma);
  // Antes que la cuenta: si el idioma no tiene texto, entrar no serviría de nada.
  if (await sinTextoEnIdioma(episodios, leer, idioma)) return respuestaLectura(404, { error: "sin-texto", ...ficha });
  const decision = await decidirTodos(crearDecisor(request), episodios);
  if (!decision.permitido) return respuestaLectura(decision.estado, { error: decision.error, ...ficha });
  const textos = await textosDe(episodios, leer, idioma);
  if (typeof textos === "string") {
    return respuestaLectura(503, { error: "no-disponible", ...ficha });
  }
  const versiculos = [...textos].flatMap(([episodio, texto]) => texto.versiculos.filter((item) => item.cap === capitulo).map((item) => ({ ...item, episodio })));
  const primero = textos.values().next().value;
  if (!primero || versiculos.length === 0) return respuestaLectura(404, { error: "sin-texto", ...ficha });
  const nota = encontrado.notas?.[crudo]?.[idioma];
  const cuerpo: CapituloLectura = {
    ...ficha,
    idioma,
    fuente: primero.fuente,
    credito: primero.credito,
    muestra: primero.muestra,
    episodios,
    sincronizado: estaSincronizado(versiculos),
    versiculos,
    audio: null,
    ...(nota ? { nota } : {}),
  };
  return respuestaLectura(200, cuerpo);
}
