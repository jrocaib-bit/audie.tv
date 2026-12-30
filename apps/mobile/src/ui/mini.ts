/** Rutas donde el mini reproductor no tiene sitio: el reproductor completo, la cola, la bienvenida, el acceso y la hoja de cuenta. */
const SIN_MINI = ["/ahora", "/bienvenida", "/cola", "/entrar", "/cuenta"];

export { RUTAS_PESTANAS } from "./pestanas";

/** El mini reproductor se ve en todas las pantallas con navegación mientras haya un episodio cargado y la persona no lo haya cerrado. */
export function debeMostrarMini({ path, cargado, cerrado = false }: { path: string; cargado: boolean; cerrado?: boolean }): boolean {
  if (!cargado || cerrado) return false;
  // El lector de libros es de lectura inmersiva: el mini reproductor no tapa la página ni su número.
  if (/^\/libros\/[^/]+\/leer$/.test(path)) return false;
  return !SIN_MINI.includes(path);
}
