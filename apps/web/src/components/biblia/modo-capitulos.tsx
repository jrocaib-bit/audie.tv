"use client";

import { nombreDeCapitulo, rutaLeerCapitulo, textosLectura, type LibroIndice } from "@audite/domain";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";

type Modo = "escuchar" | "leer";
const ModoContexto = createContext<{ modo: Modo; setModo: (modo: Modo) => void } | null>(null);

/** Lo que se hace al elegir un capítulo del índice. La elección vale para todos los libros. */
export function ModoCapitulos({ children }: { children: ReactNode }) {
  const [modo, setModo] = useState<Modo>("escuchar");
  return <ModoContexto.Provider value={{ modo, setModo }}>{children}</ModoContexto.Provider>;
}

/**
 * Capítulos de un libro para escuchar o leer. Los enlaces de escucha vienen del servidor.
 * Los de lectura se pintan al elegir «Leer», para no duplicar los 1328 enlaces en el HTML.
 */
export function CapitulosDelLibro({ libro, lang, children }: { libro: Pick<LibroIndice, "id" | "titulo"> & { numeros: number[] }; lang: string; children: ReactNode }) {
  const contexto = useContext(ModoContexto);
  if (!contexto) return children;
  const ui = lang === "en" ? "en" : "es";
  const tx = textosLectura(ui);
  const { modo, setModo } = contexto;
  return (
    <>
      <div role="group" aria-label={tx.modoBiblia} className="mb-3 inline-flex gap-1 rounded-full border border-[#2E2924] p-1">
        {(["escuchar", "leer"] as const).map((opcion) => (
          <button key={opcion} type="button" aria-pressed={modo === opcion} onClick={() => setModo(opcion)} className="min-h-11 rounded-full px-5 text-sm text-[#F4ECE2] aria-pressed:bg-[#E0C48A] aria-pressed:text-[#100E0C]">
            {tx[opcion]}
          </button>
        ))}
      </div>
      <div hidden={modo === "leer"}>{children}</div>
      {modo === "leer" ? (
        <ul aria-label={`${tx.leer} ${libro.titulo[ui]}`} className="biblia-capitulos">
          {libro.numeros.map((n) => (
            <li key={n}>
              <Link href={rutaLeerCapitulo(lang, libro.id, n)} prefetch={false} aria-label={`${tx.leer} ${nombreDeCapitulo(libro, n, ui)}`}>{n}</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
