import { leerProgresoRetos } from "@audite/domain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef } from "react";
import { medir } from "../medicion";
import { CLAVE_RETOS_APP, emitirEventosReto, empezarRetoApp, sincronizarRetoApp, type EventoReto, type PasoMedible, type RetosGuardados } from "../reto-medicion";

let cola: Promise<void> = Promise.resolve();

/** Lee, cambia y guarda en orden; solo emite si se pudo guardar (así un día no se mide dos veces). */
export function actualizarRetos(cambio: (guardado: RetosGuardados) => { guardado: RetosGuardados; eventos: EventoReto[] }): Promise<void> {
  const paso = cola.then(async () => {
    const guardado = leerProgresoRetos(await AsyncStorage.getItem(CLAVE_RETOS_APP));
    const r = cambio(guardado);
    if (r.guardado !== guardado) await AsyncStorage.setItem(CLAVE_RETOS_APP, JSON.stringify(r.guardado));
    emitirEventosReto(r.eventos, medir);
  });
  cola = paso.catch(() => undefined);
  return paso;
}

/**
 * Medición del reto en la app: `empezar` emite `challenge_started` una vez; cada día cuyo episodio se completa
 * emite `challenge_day_completed` (y `challenge_completed` con el último) una sola vez y escribe en `reto_progreso`.
 */
export function useRetoMedicion(retoId: string, pasos: readonly PasoMedible[], completado: (episodio?: string) => boolean, hoy: string): () => void {
  const ultimo = useRef({ pasos, completado, hoy });
  ultimo.current = { pasos, completado, hoy };
  const hechos = pasos.filter((p) => completado(p.episodio)).map((p) => p.dia).join(",");

  useEffect(() => {
    if (!retoId) return;
    const { pasos: lista, completado: hecho, hoy: fecha } = ultimo.current;
    actualizarRetos((g) => sincronizarRetoApp(g, retoId, lista, hecho, fecha)).catch(() => console.warn("[reto] progreso"));
  }, [retoId, hechos]);

  return useCallback(() => {
    if (!retoId) return;
    const { pasos: lista, completado: hecho, hoy: fecha } = ultimo.current;
    actualizarRetos((g) => {
      const inicio = empezarRetoApp(g, retoId);
      const dias = sincronizarRetoApp(inicio.guardado, retoId, lista, hecho, fecha);
      return { guardado: dias.guardado, eventos: [...inicio.eventos, ...dias.eventos] };
    }).catch(() => console.warn("[reto] progreso"));
  }, [retoId]);
}
