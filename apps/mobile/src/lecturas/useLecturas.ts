import { CLAVE_TEXTO_MODO, CLAVE_TEXTO_TAMANO, TAMANO_INICIAL, diaEnMadrid, leerModo, leerTamano, pasoTamano, type EstadoCapitulo, type EstadoDia, type ModoTexto } from "@audite/domain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { supabaseApp, tokenAcceso } from "../auth";
import { baseDeContenido } from "../entorno";
import { mockDeDesarrollo } from "../libros/config";
import { crearLecturas, type OpcionesCarga, type Resultado } from "./almacen";

/** Una sola copia para toda la app. En desarrollo admite la cuenta simulada de EXPO_PUBLIC_LIBROS_MOCK. */
const lecturas = crearLecturas({ almacen: AsyncStorage, base: baseDeContenido(), token: tokenAcceso, mock: () => mockDeDesarrollo(null) });

/** Si Supabase conserva una sesión en el dispositivo, aunque ahora no pueda renovarla. */
async function haySesionGuardada(): Promise<boolean> {
  return (await AsyncStorage.getAllKeys()).some((clave) => /^sb-.+-auth-token$/.test(clave));
}

/** El día de hoy en España. Se pone al día al volver a la app. */
export function useHoyMadrid(): string {
  const [hoy, setHoy] = useState(() => diaEnMadrid(new Date()));
  useEffect(() => {
    const aviso = AppState.addEventListener("change", (estado) => {
      if (estado === "active") setHoy(diaEnMadrid(new Date()));
    });
    return () => aviso.remove();
  }, []);
  return hoy;
}

/** Va una vez, en el marco de la app: ata la copia a la cuenta y descarga hoy y los próximos días. */
export function useSesionDeLecturas(idioma: "es" | "en"): void {
  const hoy = useHoyMadrid();
  const generacion = useSyncExternalStore(lecturas.suscribir, lecturas.generacion, lecturas.generacion);
  useEffect(() => {
    // Solo escucha: entrar y salir siguen donde estaban.
    const suscripcion = supabaseApp()?.auth.onAuthStateChange((evento, sesion) => {
      void lecturas.alCambiarSesion(evento, sesion?.user.id ?? null, haySesionGuardada);
    });
    return () => suscripcion?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    void lecturas.precargar(hoy, idioma);
    const aviso = AppState.addEventListener("change", (estado) => {
      if (estado === "active") void lecturas.precargar(diaEnMadrid(new Date()), idioma);
    });
    return () => aviso.remove();
  }, [hoy, idioma, generacion]);
}

export function useLecturasActivas(): boolean {
  return useSyncExternalStore(lecturas.suscribir, lecturas.activo, lecturas.activo);
}

export function useRangoLecturas() {
  return useSyncExternalStore(lecturas.suscribir, lecturas.rango, lecturas.rango);
}

type Carga<E> = { resultado: Resultado<E> | null; reintentar: () => void };

/** El resultado lleva la clave de lo que se pidió: con otra cuenta u otro día vuelve a «cargando» en el acto. */
function useCarga<E>(clave: string, pedir: (opciones: OpcionesCarga<E>) => Promise<Resultado<E> | null>): Carga<E> {
  const generacion = useSyncExternalStore(lecturas.suscribir, lecturas.generacion, lecturas.generacion);
  const [intento, setIntento] = useState(0);
  const [hecho, setHecho] = useState<{ clave: string; resultado: Resultado<E> } | null>(null);
  const completa = `${generacion}|${clave}`;
  useEffect(() => {
    let vivo = true;
    const poner = (resultado: Resultado<E> | null) => {
      if (vivo && resultado) setHecho({ clave: completa, resultado });
    };
    void pedir({ alGuardado: poner, forzar: intento > 0 }).then(poner);
    return () => {
      vivo = false;
    };
    // `pedir` cambia en cada pintado. Lo que manda es la clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completa, intento]);
  const reintentar = useCallback(() => {
    setHecho(null);
    setIntento((n) => n + 1);
  }, []);
  return { resultado: hecho?.clave === completa ? hecho.resultado : null, reintentar };
}

export function useDia(fecha: string, idioma: "es" | "en"): Carga<EstadoDia> {
  return useCarga(`dia.${idioma}.${fecha}`, (opciones) => lecturas.dia(fecha, idioma, opciones));
}

export function useCapitulo(libro: string, capitulo: number, idioma: "es" | "en"): Carga<EstadoCapitulo> {
  return useCarga(`capitulo.${idioma}.${libro}.${capitulo}`, (opciones) => lecturas.capitulo(libro, capitulo, idioma, opciones));
}

/** Tamaño de letra y modo claro u oscuro. Los comparten el panel del reproductor, las lecturas y los capítulos. */
export function usePreferenciasTexto() {
  const [tamano, setTamano] = useState(TAMANO_INICIAL);
  const [modo, setModo] = useState<ModoTexto>("noche");
  useEffect(() => {
    void AsyncStorage.multiGet([CLAVE_TEXTO_TAMANO, CLAVE_TEXTO_MODO]).then((pares) => {
      const mapa = new Map(pares);
      setTamano(leerTamano(mapa.get(CLAVE_TEXTO_TAMANO)));
      setModo(leerModo(mapa.get(CLAVE_TEXTO_MODO)));
    });
  }, []);
  return {
    tamano,
    modo,
    cambiarTamano(delta: -1 | 1) {
      const siguiente = pasoTamano(tamano, delta);
      setTamano(siguiente);
      void AsyncStorage.setItem(CLAVE_TEXTO_TAMANO, String(siguiente));
    },
    alternarModo() {
      const siguiente: ModoTexto = modo === "noche" ? "dia" : "noche";
      setModo(siguiente);
      void AsyncStorage.setItem(CLAVE_TEXTO_MODO, siguiente);
    },
  };
}
