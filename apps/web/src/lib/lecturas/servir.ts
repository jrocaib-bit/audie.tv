/** Une referencias, texto y acceso. SOLO SERVIDOR. El texto solo sale si hay permiso sobre todos sus episodios. */
import "server-only";
import {
  FUENTE_TORRES_AMAT,
  estaSincronizado,
  versiculosDeTramos,
  type EstadoLecturaServida,
  type LecturaServida,
  type LecturasDelDia,
  type OpcionServida,
  type TextoEpisodio,
} from "@audite/domain";
import { crearDecisor, decidirTodos } from "@/lib/texto/acceso";
import { leerTexto, type LecturaTexto } from "@/lib/texto/almacen";
import type { IdiomaTexto } from "@/lib/texto/esquema";
import type { DatosLecturas, DiaDatos, OpcionDatos } from "./esquema";

type Idioma = IdiomaTexto;

/** Motivos que dependen de la petición y no de los datos. */
const MOTIVOS_SERVIDOR: Record<string, { es: string; en: string }> = {
  "sin-sesion": { es: "Entra en tu cuenta para leer el texto.", en: "Sign in to read the text." },
  "sin-permiso": { es: "El texto llega con Audite Premium.", en: "The text comes with Audite Premium." },
  "no-disponible": { es: "El texto no ha cargado.", en: "The text could not be loaded." },
  "idioma-sin-texto": { es: "Todavía no hay texto en este idioma.", en: "There is no text in this language yet." },
};

function motivoDe(codigo: string, idioma: Idioma, motivos: DatosLecturas["motivos"] = {}) {
  const textos = motivos[codigo] ?? MOTIVOS_SERVIDOR[codigo];
  return { codigo, texto: textos?.[idioma] ?? codigo };
}

/** Lee cada episodio una vez por petición. */
export function lectorDeTextos(idioma: Idioma): (id: string) => Promise<LecturaTexto> {
  const vistos = new Map<string, Promise<LecturaTexto>>();
  return (id) => {
    const guardado = vistos.get(id) ?? leerTexto(idioma, id);
    vistos.set(id, guardado);
    return guardado;
  };
}

/** Lee todos los episodios, o devuelve el código del motivo por el que no se puede. */
export async function textosDe(ids: readonly string[], leer: (id: string) => Promise<LecturaTexto>, idioma: Idioma): Promise<Map<string, TextoEpisodio> | string> {
  const textos = new Map<string, TextoEpisodio>();
  for (const id of ids) {
    const lectura = await leer(id);
    if (lectura.estado === "sin-texto") return idioma === "es" ? "no-disponible" : "idioma-sin-texto";
    if (lectura.estado === "invalido") return "no-disponible";
    textos.set(id, lectura.texto);
  }
  return textos;
}

/** En inglés todavía no hay texto de todos los episodios. En español la falta de un texto se trata como un fallo. */
export async function sinTextoEnIdioma(ids: readonly string[], leer: (id: string) => Promise<LecturaTexto>, idioma: Idioma): Promise<boolean> {
  return idioma !== "es" && (await textosDe(ids, leer, idioma)) === "idioma-sin-texto";
}

export async function servirDia(request: Request, dia: DiaDatos, datos: DatosLecturas, idioma: Idioma): Promise<LecturasDelDia> {
  const decidir = crearDecisor(request);
  const leer = lectorDeTextos(idioma);
  let credito: string | null = null;

  async function servirOpcion(opcion: OpcionDatos): Promise<OpcionServida> {
    const base: OpcionServida = {
      clase: opcion.clase,
      ...(opcion.conjunto ? { conjunto: opcion.conjunto } : {}),
      referencia: opcion.referencia[idioma],
      referenciaOriginal: opcion.referencia.original,
      audioId: opcion.audioId,
      estado: opcion.estado,
      episodios: opcion.episodios ?? [],
      ...(opcion.numeracionDistinta ? { numeracionDistinta: true as const } : {}),
      ...(opcion.otraRecension ? { otraRecension: true as const } : {}),
      audio: null,
    };
    if (opcion.estado !== "texto" || !opcion.tramos || !opcion.episodios) {
      const motivo = motivoDe(opcion.motivo ?? "no-disponible", idioma, datos.motivos);
      return { ...base, motivo: opcion.faltan ? { ...motivo, texto: `${motivo.texto} (${opcion.faltan.join(", ")})` } : motivo };
    }
    // Si el idioma no tiene texto se dice antes de pedir la cuenta: entrar no serviría de nada.
    if (await sinTextoEnIdioma(opcion.episodios, leer, idioma)) return { ...base, estado: "sin-texto", motivo: motivoDe("idioma-sin-texto", idioma) };
    const decision = await decidirTodos(decidir, opcion.episodios);
    if (!decision.permitido) return { ...base, estado: "bloqueada", motivo: motivoDe(decision.error, idioma) };
    const textos = await textosDe(opcion.episodios, leer, idioma);
    if (typeof textos === "string") return { ...base, estado: "sin-texto", motivo: motivoDe(textos, idioma) };
    // Los tramos usan la numeración de Torres Amat. Con otra fuente apuntarían a otros versículos.
    const mismaFuente = [...textos.values()].every((texto) => texto.fuente === FUENTE_TORRES_AMAT);
    const versiculos = mismaFuente ? versiculosDeTramos(opcion.tramos, new Map([...textos].map(([id, texto]) => [id, texto.versiculos]))) : null;
    if (!versiculos) return { ...base, estado: "sin-texto", motivo: motivoDe("no-disponible", idioma) };
    credito = textos.values().next().value?.credito ?? null;
    return { ...base, versiculos, sincronizado: estaSincronizado(versiculos) };
  }

  async function servirLectura(lectura: DiaDatos["misas"][number]["lecturas"][number]): Promise<LecturaServida> {
    const opciones = await Promise.all(lectura.opciones.map(servirOpcion));
    const estado: EstadoLecturaServida = opciones.find((item) => item.versiculos)?.estado ?? opciones.find((item) => item.estado === "bloqueada")?.estado ?? opciones[0]?.estado ?? lectura.estado;
    return {
      id: lectura.id,
      tipo: lectura.tipo,
      estado,
      ...(lectura.motivo ? { motivo: motivoDe(lectura.motivo, idioma, datos.motivos) } : {}),
      opciones,
    };
  }

  const misas = await Promise.all(
    dia.misas.map(async (misa) => ({
      id: misa.id,
      nombre: misa.nombre[idioma],
      clase: misa.clase,
      color: misa.color,
      ...(misa.feria ? { feria: misa.feria[idioma] } : {}),
      ...(misa.propias ? { propias: misa.propias } : {}),
      ...(misa.vigiliaDe ? { vigiliaDe: misa.vigiliaDe } : {}),
      lecturas: await Promise.all(misa.lecturas.filter((lectura) => !lectura.oculta).map(servirLectura)),
    })),
  );

  return {
    fecha: dia.fecha,
    desde: datos.desde,
    hasta: datos.hasta,
    idioma,
    celebracion: { id: dia.celebracion.id, nombre: dia.celebracion[idioma], rango: dia.celebracion.rango },
    otrasCelebraciones: (dia.otrasCelebraciones ?? []).map((item) => ({ id: item.id, nombre: item[idioma], rango: item.rango, color: item.color })),
    color: dia.color,
    tiempo: dia.tiempo,
    semana: dia.semana,
    cicloDominical: dia.cicloDominical,
    cicloFerial: dia.cicloFerial,
    notas: (dia.notas ?? []).map((nota) => datos.notas[nota]?.[idioma] ?? nota),
    credito,
    misas,
  };
}
