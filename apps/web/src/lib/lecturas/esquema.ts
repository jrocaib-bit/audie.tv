/** Esquema estricto de `content/lecturas`. Rechaza claves de más: ahí solo van referencias y metadatos. */
import { ID_TEXTO } from "@audite/domain";
import { z } from "zod";

const bilingue = z.object({ es: z.string().min(1), en: z.string().min(1) }).strict();
const color = z.enum(["morado", "blanco", "verde", "rojo", "rosa"]);
const estado = z.enum(["texto", "sin-texto", "incompleta", "no-disponible"]);
const tipo = z.enum(["primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "septima", "epistola", "salmo", "aclamacion", "evangelio", "evangelio-procesion"]);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const episodio = z.string().regex(ID_TEXTO);
const etiqueta = z.string().regex(/^\d{1,3}[a-z]?(-\d{1,3})?$/);
const motivos = z.record(z.string(), z.object({ estado, es: z.string().min(1), en: z.string().min(1) }).strict());

const opcion = z
  .object({
    clase: z.enum(["principal", "alternativa", "breve"]),
    conjunto: z.number().int().positive().optional(),
    referencia: z.object({ original: z.string().min(1), es: z.string().min(1), en: z.string().min(1) }).strict(),
    audioId: z.string().regex(/^[a-z0-9._-]+$/),
    estado,
    motivo: z.string().optional(),
    faltan: z.array(z.string()).optional(),
    tramos: z.array(z.object({ episodio, capitulo: z.number().int().positive(), desde: etiqueta, hasta: etiqueta }).strict()).min(1).optional(),
    episodios: z.array(episodio).min(1).optional(),
    numeracionDistinta: z.literal(true).optional(),
    otraRecension: z.literal(true).optional(),
  })
  .strict()
  .refine((item) => (item.estado === "texto" ? Boolean(item.tramos && item.episodios) : Boolean(item.motivo) && !item.tramos), "estado y tramos no casan");

/** `oculta`: no hay pasaje bíblico que enseñar (aclamación que es una fórmula litúrgica). El servidor no la envía. */
const lectura = z
  .object({ id: z.string().min(1), tipo, estado, motivo: z.string().optional(), oculta: z.literal(true).optional(), opciones: z.array(opcion) })
  .strict()
  .refine((item) => (item.oculta ? item.tipo === "aclamacion" && item.opciones.length === 0 && Boolean(item.motivo) : item.opciones.length > 0 || Boolean(item.motivo)), "lectura sin opciones ni motivo, u oculta con citas");

const misa = z
  .object({
    id: z.string().min(1),
    nombre: bilingue,
    clase: z.enum(["principal", "alternativa", "vigilia"]),
    color,
    feria: bilingue.optional(),
    propias: z.array(tipo).optional(),
    vigiliaDe: fecha.optional(),
    lecturas: z.array(lectura).min(1),
  })
  .strict();

const celebracion = z.object({ id: z.string().min(1), es: z.string().min(1), en: z.string().min(1), rango: z.string().min(1) }).strict();

const dia = z
  .object({
    fecha,
    celebracion,
    otrasCelebraciones: z.array(celebracion.extend({ color }).strict()).optional(),
    color,
    tiempo: z.enum(["adviento", "navidad", "ordinario", "cuaresma", "semana-santa", "triduo", "pascua"]),
    semana: z.number().int().positive().nullable(),
    cicloDominical: z.enum(["A", "B", "C"]),
    cicloFerial: z.enum(["par", "impar"]),
    notas: z.array(z.string()).optional(),
    misas: z.array(misa).min(1),
  })
  .strict();

export const esquemaLecturas = z
  .object({
    version: z.literal(1),
    desde: fecha,
    hasta: fecha,
    region: z.string(),
    traduccion: z.literal("torres-amat"),
    fuentes: z.string(),
    motivos,
    notas: z.record(z.string(), bilingue),
    dias: z.array(dia).min(1),
  })
  .strict();

export const esquemaCapitulos = z
  .object({
    version: z.literal(1),
    traduccion: z.literal("torres-amat"),
    motivos,
    libros: z.array(
      z
        .object({
          id: z.string().regex(/^[a-z0-9]{2,5}$/),
          nombre: bilingue,
          capitulos: z.record(z.string(), z.array(episodio).min(1)),
          sinTexto: z.record(z.string(), z.string()).optional(),
          /** Aclaración que se lee junto al capítulo. */
          notas: z.record(z.string(), bilingue).optional(),
        })
        .strict(),
    ),
  })
  .strict();

export type DatosLecturas = z.infer<typeof esquemaLecturas>;
export type DiaDatos = DatosLecturas["dias"][number];
export type OpcionDatos = DiaDatos["misas"][number]["lecturas"][number]["opciones"][number];
export type DatosCapitulos = z.infer<typeof esquemaCapitulos>;
