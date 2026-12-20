import { ETIQUETA_VER_LIBRO, FRASE_EN_PREPARACION, LEYENDA_ESTANTERIA, MENSAJES_LIBROS } from "@audite/domain";

/** Cadenas fijas de la estantería. Un test comprueba que no llevan `;`, `—` ni `–`. */
export const TEXTOS_ESTANTERIA = {
  titulo: "Estantería de libros",
  toca: "Toca un libro para abrirlo",
  leyenda: LEYENDA_ESTANTERIA,
  cerrar: "Cerrar",
  cerrarAria: "Cerrar la ficha del libro",
  verLibro: ETIQUETA_VER_LIBRO,
  episodios: "Episodios relacionados",
  enPreparacion: MENSAJES_LIBROS.enPreparacion,
  frasePreparacion: FRASE_EN_PREPARACION,
  portada: "Portada: ",
} as const;

/** Pista de desliz con el número real de volúmenes de la estantería. */
export function deslizaVolumenes(total: number): string {
  return total === 1 ? "Desliza para ver el volumen" : `Desliza para ver los ${total} volúmenes`;
}

export function verEpisodios(total: number): string {
  return total === 1 ? "Ver el episodio del libro" : `Ver los ${total} episodios del libro`;
}
