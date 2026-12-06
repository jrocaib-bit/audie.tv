"use client";

import { archivoPortada } from "@audite/domain";
import { useEffect, useRef, useState } from "react";
import { Cubierta } from "./cubierta";

const SIZES = "(min-width: 768px) 320px, 144px";
const url = (volumen: number, formato: "avif" | "webp", ancho: 480 | 960) => `/api/libros/portada/${archivoPortada("cubierta", volumen, formato, ancho)}`;

/** Cubierta de la landing. `priority` solo aquí: es la imagen que más pesa en la primera pantalla. La tipográfica queda debajo y se ve si la portada no carga, también cuando el fallo ocurre antes de hidratar. */
export function PortadaLanding({ volumen, alt, titulo, libroBiblico }: { volumen: number; alt: string; titulo: string; libroBiblico?: string }) {
  const [listo, setListo] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const srcset = (formato: "avif" | "webp") => `${url(volumen, formato, 480)} 480w, ${url(volumen, formato, 960)} 960w`;

  useEffect(() => {
    const el = img.current;
    if (!el) return;
    if (el.complete) setListo(el.naturalWidth > 0);
  }, []);

  return (
    <div className="relative">
      {listo ? null : <Cubierta volumen={volumen} titulo={titulo} libroBiblico={libroBiblico} compactaMovil />}
      <picture className={listo ? "contents" : "pointer-events-none invisible absolute inset-0"}>
        <source type="image/avif" srcSet={srcset("avif")} sizes={SIZES} />
        <source type="image/webp" srcSet={srcset("webp")} sizes={SIZES} />
        <img
          ref={img}
          src={url(volumen, "webp", 480)}
          width={480}
          height={720}
          alt={alt}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          data-portada=""
          className="h-auto w-full rounded-[4px] border border-[#C9A96E]/35 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)]"
          onLoad={() => setListo(true)}
          onError={() => setListo(false)}
        />
      </picture>
    </div>
  );
}
