import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { diaEnMadrid, textosLectura } from "@audite/domain";
import { LecturasDia } from "@/components/lectura/lecturas-dia";
import { rangoDeLecturas } from "@/lib/lecturas/hoy";
import { textoActivo } from "@/lib/texto/acceso";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: { absolute: `${textosLectura(lang).lecturasDelDia} · Audite` } };
}

/** Lecturas de la misa: `/es/lecturas?fecha=AAAA-MM-DD`. El texto lo pide el navegador con la sesión. */
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  if (!textoActivo()) notFound();
  const { lang } = await params;
  const hoy = diaEnMadrid(new Date());
  const rango = (await rangoDeLecturas()) ?? { desde: hoy, hasta: hoy };
  return (
    <Suspense>
      <LecturasDia lang={lang === "en" ? "en" : "es"} hoy={hoy} rango={rango} />
    </Suspense>
  );
}
