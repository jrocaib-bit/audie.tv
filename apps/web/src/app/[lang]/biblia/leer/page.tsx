import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { textosLectura } from "@audite/domain";
import { LectorCapitulo } from "@/components/lectura/lector-capitulo";
import { textoActivo } from "@/lib/texto/acceso";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: { absolute: `${textosLectura(lang).leerCapitulo} · Audite` }, robots: { index: false, follow: false } };
}

/** Lector de capítulos: `/es/biblia/leer?libro=gn&capitulo=1`. El texto lo pide el navegador con la sesión. */
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  if (!textoActivo()) notFound();
  const { lang } = await params;
  // El contenedor ocupa sitio desde el principio. Sin él, Next no encuentra nada que subir y se llega con la página a medio bajar.
  return (
    <div className="min-h-dvh">
      <Suspense>
        <LectorCapitulo lang={lang === "en" ? "en" : "es"} />
      </Suspense>
    </div>
  );
}
