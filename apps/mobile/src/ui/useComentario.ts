import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { crearComentario, type LugarCuadro } from "../comentario-cuadro";
import { haptico } from "./tema";

const lugares = { sala: crearComentario(AsyncStorage, "sala"), reproductor: crearComentario(AsyncStorage, "reproductor") };

/** Si el comentario del cuadro está oculto en un lugar, y cómo cambiarlo. */
export function useComentario(lugar: LugarCuadro): { oculto: boolean; alternar: () => void; mostrar: () => void } {
  const comentario = lugares[lugar];
  const { oculto } = useSyncExternalStore(comentario.suscribir, comentario.estado, comentario.estado);
  const alternar = useCallback(() => {
    haptico();
    comentario.elegir(!comentario.estado().oculto);
  }, [comentario]);
  const mostrar = useCallback(() => comentario.elegir(false), [comentario]);
  return { oculto, alternar, mostrar };
}

/** De 0 (con comentario) a 1 (obra limpia), con una transición suave. Con movimiento reducido cambia al momento. */
export function useLimpieza(oculto: boolean, reducir: boolean): SharedValue<number> {
  const limpieza = useSharedValue(oculto ? 1 : 0);
  useEffect(() => {
    const destino = oculto ? 1 : 0;
    limpieza.set(reducir ? destino : withTiming(destino, { duration: 420 }));
  }, [limpieza, oculto, reducir]);
  return limpieza;
}
