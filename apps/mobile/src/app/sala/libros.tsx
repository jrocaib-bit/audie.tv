import { Redirect } from "expo-router";
import { REDIRECCIONES } from "../../ui/pestanas";

/** Ruta vieja: Libros era un segmento de La sala. Lleva a su pestaña sin apilar historial. */
export default function SalaLibrosRedirect() {
  return <Redirect href={REDIRECCIONES["/sala/libros"]} />;
}
