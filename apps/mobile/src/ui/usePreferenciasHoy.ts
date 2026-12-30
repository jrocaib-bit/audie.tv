import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { CLAVE_PREFERENCIAS_HOY, PREFERENCIAS_INICIALES, alCambiarDia, diaLocal, msHastaManana, parsePreferenciasHoy, serializarPreferenciasHoy, type PreferenciasHoy } from "../hoy-preferencias";

/** El día local. Cambia a medianoche con la app abierta y se pone al día al volver a ella. */
function useDiaLocal(): string {
  const [dia, setDia] = useState(() => diaLocal(new Date()));
  useEffect(() => {
    const poner = () => setDia(diaLocal(new Date()));
    // Un segundo de margen para no despertar justo antes de medianoche.
    const reloj = setTimeout(poner, msHastaManana(new Date()) + 1000);
    const aviso = AppState.addEventListener("change", (estado) => {
      if (estado === "active") poner();
    });
    return () => {
      clearTimeout(reloj);
      aviso.remove();
    };
  }, [dia]);
  return dia;
}

/**
 * Preferencias de Hoy guardadas en el dispositivo. Cada cambio se guarda al momento y no se sube a ningún servidor.
 * Lo que se quitó otro día y es diario ya llega visible.
 */
export function usePreferenciasHoy(): { preferencias: PreferenciasHoy; cargadas: boolean; cambiar: (siguiente: (previas: PreferenciasHoy) => PreferenciasHoy) => void } {
  const dia = useDiaLocal();
  const [estado, setEstado] = useState<{ preferencias: PreferenciasHoy; cargadas: boolean }>({ preferencias: PREFERENCIAS_INICIALES, cargadas: false });

  useEffect(() => {
    let vivo = true;
    void AsyncStorage.getItem(CLAVE_PREFERENCIAS_HOY)
      .then((texto) => parsePreferenciasHoy(texto))
      .catch(() => PREFERENCIAS_INICIALES)
      .then((preferencias) => {
        if (vivo) setEstado((previo) => (previo.cargadas ? previo : { preferencias, cargadas: true }));
      });
    return () => {
      vivo = false;
    };
  }, []);

  const cambiar = useCallback((siguiente: (previas: PreferenciasHoy) => PreferenciasHoy) => {
    setEstado((previo) => {
      const preferencias = siguiente(alCambiarDia(previo.preferencias, diaLocal(new Date())));
      void AsyncStorage.setItem(CLAVE_PREFERENCIAS_HOY, serializarPreferenciasHoy(preferencias)).catch(() => undefined);
      return { preferencias, cargadas: true };
    });
  }, []);

  const preferencias = useMemo(() => alCambiarDia(estado.preferencias, dia), [estado.preferencias, dia]);
  return { preferencias, cargadas: estado.cargadas, cambiar };
}
