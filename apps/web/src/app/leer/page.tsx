import type { Metadata } from "next";
import { Suspense } from "react";
import { LectorCapitulo } from "@/components/lectura/lector-capitulo";
import { LecturaPantalla } from "@/components/lectura-pantalla";
import { textoActivo } from "@/lib/texto/acceso";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lectura", robots: { index: false, follow: false } };

export default function Page() {
  if (!textoActivo()) return <LecturaPantalla />;
  return (
    <Suspense>
      <LectorCapitulo />
    </Suspense>
  );
}
