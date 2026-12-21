"use client";

import { ctaInscripcionReto, type EstadoInscripcionReto } from "@audite/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BotonOro } from "@/components/sala/boton-oro";
import { medir } from "@/lib/medicion";
import { estadoInscripcionReto } from "@/lib/retos-inscripcion";

/**
 * «Empezar» de la ruta pública `/{lang}/retos/{id}`. El HTML de servidor es el enlace al episodio (`cargando`).
 * Sin sesión lleva a entrar (con vuelta al reto) y no mide nada. Con sesión, la primera vez emite
 * `challenge_started` (que escribe `dia = 0` en `reto_progreso`) y sigue al episodio del catálogo.
 */
export function EmpezarReto({ lang, retoId, destino, etiqueta, className }: { lang: string; retoId: string; destino: string; etiqueta: string; className?: string }) {
  const [estado, setEstado] = useState<EstadoInscripcionReto>("cargando");
  useEffect(() => {
    let vivo = true;
    void estadoInscripcionReto(retoId).then((siguiente) => {
      if (vivo) setEstado(siguiente);
    });
    return () => {
      vivo = false;
    };
  }, [retoId]);
  const cta = ctaInscripcionReto(estado, lang, `/${lang}/retos/${retoId}`, destino);
  return (
    <BotonOro asChild className={className}>
      <Link
        href={cta.href}
        data-inscripcion={estado}
        onClick={() => {
          if (!cta.emitir) return;
          medir("challenge_started", { reto_id: retoId });
          setEstado("inscrito");
        }}
      >
        {etiqueta}
      </Link>
    </BotonOro>
  );
}
