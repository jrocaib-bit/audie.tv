"use client";

import { useLibrary } from "@/components/library";

/** La lectura con texto real llega con su interfaz propia sobre `/api/biblia` y `/api/lecturas`. */
export function LecturaPantalla() {
  const { settings } = useLibrary();
  const es = settings.uiLocale === "es";

  return (
    <main id="contenido" className="app-clear mx-auto w-full max-w-lg px-4 pt-4">
      <h1 className="font-display text-4xl leading-none">{es ? "Lectura" : "Reading"}</h1>
      <p className="mt-4 text-sm">{es ? "Pronto" : "Soon"}</p>
    </main>
  );
}
