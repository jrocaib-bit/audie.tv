"use client";

import { CLAVE_TEXTO_MODO, CLAVE_TEXTO_TAMANO, TAMANO_INICIAL, leerModo, leerTamano, pasoTamano, type ModoTexto } from "@audite/domain";
import { useEffect, useState } from "react";

function leerPreferencia(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardarPreferencia(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* Sin almacenamiento, la preferencia dura la sesión. */
  }
}

/** Tamaño de letra y modo claro u oscuro. Los comparten el panel del reproductor, las lecturas y los capítulos. */
export function usePreferenciasTexto() {
  const [tamano, setTamano] = useState(TAMANO_INICIAL);
  const [modo, setModo] = useState<ModoTexto>("noche");
  useEffect(() => {
    // Se leen tras montar para que el HTML del servidor y el del cliente coincidan.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTamano(leerTamano(leerPreferencia(CLAVE_TEXTO_TAMANO)));
    setModo(leerModo(leerPreferencia(CLAVE_TEXTO_MODO)));
  }, []);
  return {
    tamano,
    modo,
    cambiarTamano(delta: -1 | 1) {
      const siguiente = pasoTamano(tamano, delta);
      setTamano(siguiente);
      guardarPreferencia(CLAVE_TEXTO_TAMANO, String(siguiente));
    },
    alternarModo() {
      const siguiente: ModoTexto = modo === "noche" ? "dia" : "noche";
      setModo(siguiente);
      guardarPreferencia(CLAVE_TEXTO_MODO, siguiente);
    },
  };
}
