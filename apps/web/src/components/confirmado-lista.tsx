"use client";

import { useEffect } from "react";
import { medir } from "@/lib/medicion";
import { formIdDeLista } from "@/lib/formularios/lista-confirmada";
import type { ListaCorreo } from "@/lib/formularios/logica";

export function ConfirmadoLista({ lista }: { lista: ListaCorreo }) {
  useEffect(() => {
    medir("signup_confirmed", { form_id: formIdDeLista(lista), cta_id: "confirmar", ubicacion: "correo", idioma: "es", plataforma: "web", opt_in_correo: true });
  }, [lista]);
  return null;
}
