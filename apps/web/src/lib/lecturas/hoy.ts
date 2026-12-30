/** Datos de las lecturas que la web pinta en el servidor. Referencias y celebraciones, sin texto bíblico. SOLO SERVIDOR. */
import "server-only";
import { diaEnMadrid, evangelioDelDia, type EvangelioDelDia, type RangoFechas } from "@audite/domain";
import { textoActivo } from "@/lib/texto/acceso";
import { datosLecturas } from "./almacen";

/** El Evangelio de hoy en España. Null con la función apagada, sin datos o fuera del rango. */
export async function evangelioDeHoy(lang: string, ahora = new Date()): Promise<EvangelioDelDia | null> {
  if (!textoActivo()) return null;
  const idioma = lang === "en" ? "en" : "es";
  const dia = (await datosLecturas())?.dias.get(diaEnMadrid(ahora));
  if (!dia) return null;
  return evangelioDelDia({
    fecha: dia.fecha,
    color: dia.color,
    celebracion: { id: dia.celebracion.id, nombre: dia.celebracion[idioma], rango: dia.celebracion.rango },
    misas: dia.misas.map((misa) => ({
      id: misa.id,
      clase: misa.clase,
      lecturas: misa.lecturas.map((lectura) => ({ tipo: lectura.tipo, opciones: lectura.opciones.map((opcion) => ({ referencia: opcion.referencia[idioma] })) })),
    })),
  });
}

/** Primer y último día con lecturas. */
export async function rangoDeLecturas(): Promise<RangoFechas | null> {
  const datos = (await datosLecturas())?.datos;
  return datos ? { desde: datos.desde, hasta: datos.hasta } : null;
}
