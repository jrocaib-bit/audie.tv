import type { Metadata } from "next";
import { TarjetaEvangelio } from "@/components/lectura/tarjeta-evangelio";
import { SitioHome } from "@/components/sitio";
import { evangelioDeHoy } from "@/lib/lecturas/hoy";
import { canonicalPropio } from "@/lib/sitio-publico";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { alternates: { canonical: canonicalPropio(`/${lang}`, lang) } };
}

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const evangelio = await evangelioDeHoy(lang);
  return <SitioHome lang={lang} evangelio={evangelio ? <TarjetaEvangelio evangelio={evangelio} lang={lang} /> : null} />;
}
