import type { ListaCorreo } from "./logica";

/** Sin dependencias de Node: se usa en el servidor y en `ConfirmadoLista` (cliente). */
export function listaDeParametro(valor: unknown): ListaCorreo | null {
  return valor === "boletin" || valor === "lanzamiento_app" ? valor : null;
}

/** El mismo `form_id` con el que se midió el alta: «Avísame» de la app o la lista de correo del pie. */
export function formIdDeLista(lista: ListaCorreo): "avisame_app" | "lista_correo" {
  return lista === "lanzamiento_app" ? "avisame_app" : "lista_correo";
}
