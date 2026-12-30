import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LecturaPantalla } from "@/components/lectura-pantalla";
import { textoActivo } from "@/lib/texto/acceso";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lectura", robots: { index: false, follow: false } };

/** Dirección antigua del lector. Con el texto activo lleva al mismo capítulo en `/[lang]/biblia/leer`. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!textoActivo()) return <LecturaPantalla />;
  const { lang, ...resto } = await searchParams;
  const parametros = new URLSearchParams(Object.entries(resto).flatMap(([clave, valor]) => (typeof valor === "string" ? [[clave, valor]] : [])));
  redirect(`/${lang === "en" ? "en" : "es"}/biblia/leer${parametros.size > 0 ? `?${parametros}` : ""}`);
}
