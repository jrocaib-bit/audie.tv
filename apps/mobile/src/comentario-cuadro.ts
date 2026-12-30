/**
 * Ver un cuadro sin su comentario. Módulo puro: la preferencia guardada y el encuadre de la obra limpia.
 * La sala y el reproductor recuerdan su elección por separado: esconden cosas distintas.
 */

export type LugarCuadro = "sala" | "reproductor";

const PREFIJO = "audite.cuadro.comentario.v1.";
export const claveComentario = (lugar: LugarCuadro) => `${PREFIJO}${lugar}`;

type Almacen = { getItem: (clave: string) => Promise<string | null>; setItem: (clave: string, valor: string) => Promise<unknown> };

/** Solo «oculto» oculta. Cualquier otra cosa guardada, o nada, enseña el comentario. */
export function leerOculto(valor: string | null): boolean {
  return valor === "oculto";
}

export type EstadoComentario = { oculto: boolean; cargado: boolean };

/**
 * La elección de un lugar, compartida por quien la use y guardada en el dispositivo.
 * Si la persona elige antes de que termine la lectura, manda lo que ha elegido.
 */
export function crearComentario(almacen: Almacen, lugar: LugarCuadro) {
  let estado: EstadoComentario = { oculto: false, cargado: false };
  let leyendo = false;
  const oyentes = new Set<() => void>();
  const poner = (oculto: boolean) => {
    if (estado.cargado && estado.oculto === oculto) return;
    estado = { oculto, cargado: true };
    oyentes.forEach((avisar) => avisar());
  };
  const leer = () => {
    if (leyendo) return;
    leyendo = true;
    void almacen
      .getItem(claveComentario(lugar))
      .catch(() => null)
      .then((valor) => {
        if (!estado.cargado) poner(leerOculto(valor));
      });
  };
  return {
    estado: () => estado,
    suscribir(avisar: () => void) {
      oyentes.add(avisar);
      leer();
      return () => {
        oyentes.delete(avisar);
      };
    },
    elegir(oculto: boolean) {
      poner(oculto);
      void almacen.setItem(claveComentario(lugar), oculto ? "oculto" : "visible").catch(() => undefined);
    },
  };
}

export type Encuadre = { scale: number; ty: number };

/**
 * Cámara para ver la obra entera, con su marco, lo más grande que cabe entre la cabecera y el botón de abajo.
 * La cámara de La sala escala desde el centro de la obra, que está a `centroY` del borde superior.
 */
export function encuadreLimpio({ stageW, stageH, ancho, alto, centroY, arriba, abajo, lado }: { stageW: number; stageH: number; ancho: number; alto: number; centroY: number; arriba: number; abajo: number; lado: number }): Encuadre {
  const libreW = Math.max(1, stageW - 2 * lado);
  const libreH = Math.max(1, stageH - arriba - abajo);
  if (!(ancho > 0) || !(alto > 0)) return { scale: 1, ty: 0 };
  return { scale: Math.min(libreW / ancho, libreH / alto), ty: arriba + libreH / 2 - centroY };
}
