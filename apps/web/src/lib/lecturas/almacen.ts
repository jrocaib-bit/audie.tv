/**
 * Referencias de las lecturas y de los capítulos. SOLO SERVIDOR.
 * Se leen del disco para que el fichero no entre en ningún bundle del navegador.
 */
import "server-only";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { esquemaCapitulos, esquemaLecturas, type DatosCapitulos, type DatosLecturas, type DiaDatos } from "./esquema";

function carpeta(): string | null {
  const raiz = process.cwd();
  for (const candidata of [
    path.resolve(/*turbopackIgnore: true*/ raiz, "content/lecturas"),
    path.resolve(/*turbopackIgnore: true*/ raiz, "../../content/lecturas"),
  ]) {
    if (existsSync(/*turbopackIgnore: true*/ candidata)) return candidata;
  }
  return null;
}

async function leer(nombre: string): Promise<unknown> {
  const base = carpeta();
  if (!base) throw new Error("sin carpeta de lecturas");
  return JSON.parse(await readFile(/*turbopackIgnore: true*/ path.join(base, nombre), "utf8")) as unknown;
}

export type LecturasIndexadas = { datos: DatosLecturas; dias: Map<string, DiaDatos> };

let lecturas: Promise<LecturasIndexadas | null> | null = null;
let capitulos: Promise<DatosCapitulos | null> | null = null;

/** Un fallo no se guarda: la siguiente petición lo vuelve a intentar. El log no lleva la ruta del disco. */
function sinRuta(nombre: string): null {
  console.warn(`[lecturas] fichero ausente o fuera de esquema: ${nombre}`);
  return null;
}

export async function datosLecturas(): Promise<LecturasIndexadas | null> {
  lecturas ??= leer("2027.json")
    .then((crudo) => {
      const datos = esquemaLecturas.parse(crudo);
      return { datos, dias: new Map(datos.dias.map((dia) => [dia.fecha, dia])) };
    })
    .catch(() => sinRuta("2027.json"));
  const resultado = await lecturas;
  if (!resultado) lecturas = null;
  return resultado;
}

export async function datosCapitulos(): Promise<DatosCapitulos | null> {
  capitulos ??= leer("capitulos.json")
    .then((crudo) => esquemaCapitulos.parse(crudo))
    .catch(() => sinRuta("capitulos.json"));
  const resultado = await capitulos;
  if (!resultado) capitulos = null;
  return resultado;
}
