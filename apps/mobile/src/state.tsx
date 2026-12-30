import indiceJson from "../../../content/canon/catalogo-indice.json";
import genesisJson from "../../../content/canon/libros/gn.json";
import resumenesEstilo from "../../../content/catalog/resumenes-estilo.json";
import {
  STORAGE_KEYS,
  addToPath,
  dailyListening,
  formatSleepRemaining,
  localIsoDate,
  recordListeningDay,
  sleepDeadline,
  sleepHasElapsed,
  defaultSettings,
  emptyPath,
  emptyProgress,
  parsePath,
  migrarCamino,
  migrarProgreso,
  parseProgress,
  parseSettings,
  esIdiomaInterfaz,
  idiomaDeEtiqueta,
  tieneAudioEn,
  playableIds,
  playableEpisodes,
  recordListen,
  removeFromPath,
  resumePosition,
  sanitizePath,
  segmentAt,
  urisDeReproduccion,
  type AppCatalog,
  type Episode,
  type DailyPlan,
  type ListeningPath,
  type PlaybackRate,
  type ProgressState,
  type Sesion,
  type Settings,
  type SleepMinutes,
} from "@audite/domain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import { parseEpisodioActual, segundoDeArranque } from "./actual";
import { decidirReproduccion, episodiosDeReto } from "./acceso";
import { crearCacheAudio, necesitaRenovar, resolverAudio, type CacheAudio, type ErrorAudio } from "./audio-url";
import { supabaseApp, tokenAcceso } from "./auth";
import { CLAVE_COLA, CONTEXTO_DEFECTO, construirCola, infoPaso, parseContexto, planVentana, posicionEn, textoContexto, vecino, type ContextoCola, type FuentesCola, type NombresCola } from "./cola";
import { datosDeReto } from "./temporadas";
import { leerDescargas } from "./descargas";
import { obraDeEpisodio, obraWebp } from "../../../packages/content/src/obras-visibles";
import { baseDeContenido, uriDeObra } from "./entorno";
import { setAudioModeAsync, useAudioPlaylist, useAudioPlaylistStatus } from "expo-audio";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { aplicarEstiloResumenes, type CapaEstilo } from "./resumenes-estilo";
import { debeReafirmarSesion, MODO_AUDIO, REAFIRMAR_MS } from "./audio-sesion";
import {
  ESPERA_BUSQUEDA_MS,
  ESPERA_PLAY_MS,
  actualizarBusqueda,
  actualizarIntencion,
  cambioNativoValido,
  decidirPaso,
  destinoDeSalto,
  faltanEnVentana,
  limitar,
  nuevaBusqueda,
  nuevaIntencion,
  posicionMostrada,
  sonandoMostrado,
  type Busqueda,
  type Intencion,
} from "./reproductor";
import { crearReloj, type Reloj } from "./reloj";
/** Espera máxima por la URL del episodio anterior antes de empezar el actual (ms). */
const ESPERA_ANTERIOR_MS = 250;
/** Tras cargar o cambiar de episodio desde la app, se ignoran los cambios de pista nativos durante este tiempo (ms). */
const CALMA_CAMBIO_MS = 800;
/** Cada cuántos segundos de escucha se guarda el avance mientras suena (también al pausar, terminar y salir). */
const INTERVALO_PROGRESO_S = 5;
const contentBase = baseDeContenido();

const indice = indiceJson as AppCatalog;
const genesis = genesisJson as { episodios: AppCatalog["pendientes"] };
export const catalog: AppCatalog = {
  ...indice,
  pendientes: genesis.episodios,
  rangos: indice.rangos ?? [],
  episodes: aplicarEstiloResumenes(indice.episodes, resumenesEstilo as CapaEstilo),
};

const reproducibles = playableEpisodes(catalog);
const episodiosPorId = new Map(reproducibles.map((item) => [item.id, item]));
const fuentesCola: FuentesCola = { rangos: catalog.rangos, pasosReto: episodiosDeReto };
const nombresCola: NombresCola = {
  libro: (id, lang) => catalog.books.find((libro) => libro.id === id)?.name[lang],
  reto: (id) => {
    const reto = datosDeReto(id);
    return reto ? (reto.tituloCorto ?? reto.titulo) : undefined;
  },
};
const grabado = (id: string) => episodiosPorId.has(id);
const duraciones = Object.fromEntries(reproducibles.map((item) => [item.id, item.durationSeconds]));

type MobileLibrary = {
  catalog: AppCatalog;
  settings: Settings;
  progress: ProgressState;
  path: ListeningPath;
  hydrated: boolean;
  daily: DailyPlan;
  /** Posición del episodio en este momento, para leerla al pulsar algo. Para pintarla usa `useTiempo`. */
  tiempoActual: () => number;
  playing: boolean;
  updateSettings: (patch: Partial<Settings>) => void;
  addEpisode: (id: string) => void;
  removeEpisode: (id: string) => void;
  /** Episodio cargado en el reproductor. */
  currentEpisode: Episode | null;
  /** Episodio cuyo audio se ha cargado en esta sesión. */
  cargadoId: string | null;
  /** True si hay un episodio explícitamente guardado o seleccionado por el usuario. */
  tieneActualGuardado: boolean;
  /** Sesión de la cuenta (null si no se ha entrado). */
  sesion: Sesion | null;
  /** Episodio que se quiso escuchar sin cuenta; arranca solo al entrar. */
  pendiente: string | null;
  setPendiente: (id: string | null) => void;
  /** Segundo en el que se quiso empezar el pendiente. Undefined si no se pidió ninguno. */
  pendienteEn: number | undefined;
  /** Estado de la carga del audio del episodio actual. */
  estadoAudio: "inactivo" | "cargando" | "listo" | "error";
  errorAudio: ErrorAudio | null;
  /** Carga el episodio y lo reproduce. Si ya es el actual, solo reanuda. Con `segundo` arranca ahí en los dos casos. */
  playEpisode: (id: string, opciones?: { contexto?: ContextoCola; pos?: number; segundo?: number }) => void;
  /** Cola de escucha del contexto (reto, camino o libro) y posición actual. */
  contexto: ContextoCola;
  colaIds: string[];
  posCola: number;
  siguiente: () => void;
  /** Pasados 3 s vuelve al principio, como en un reproductor de música. Con `directo` va siempre al episodio anterior. */
  anterior: (opciones?: { directo?: boolean }) => void;
  irAPos: (pos: number) => void;
  /** Vuelve a pedir el audio del episodio actual. */
  reintentar: () => void;
  toggle: () => void;
  seekBy: (delta: number) => void;
  /** Salta a un segundo de la línea de tiempo del episodio. */
  seek: (seconds: number) => void;
  restart: () => void;
  setRate: (rate: PlaybackRate) => void;
  setSleep: (minutes: SleepMinutes | null) => void;
  /** La persona cerró el mini reproductor. Vuelve a verse al reproducir algo. */
  reproductorCerrado: boolean;
  /** Detiene el audio, guarda la posición, quita los controles del sistema y oculta el mini reproductor. */
  cerrarReproductor: () => void;
  sleepLabel: string | null;
};

const CLAVE_PENDIENTE = "audite.pendiente.v1";
const CLAVE_CERRADO = "audite.reproductor-cerrado.v1";

const MobileContext = createContext<MobileLibrary | null>(null);
const RelojContext = createContext<Reloj>(crearReloj());

export function useMobileLibrary(): MobileLibrary {
  const value = useContext(MobileContext);
  if (!value) throw new Error("useMobileLibrary must be used inside MobileProvider");
  return value;
}

/** Posición de reproducción en segundos. Repinta solo el componente que la usa, 4 veces por segundo. */
export function useTiempo(): number {
  const reloj = useContext(RelojContext);
  return useSyncExternalStore(reloj.subscribe, reloj.get, reloj.get);
}

/** Algo que depende del tiempo pero cambia poco (p. ej. la obra o el subtítulo). Solo repinta cuando cambia el resultado. */
export function useDelTiempo<T extends string | number | boolean | null>(calcular: (segundos: number) => T): T {
  const reloj = useContext(RelojContext);
  const ref = useRef(calcular);
  ref.current = calcular;
  const leer = useCallback(() => ref.current(reloj.get()), [reloj]);
  return useSyncExternalStore(reloj.subscribe, leer, leer);
}

/** Función estable que siempre llama a la última versión: el valor del contexto no cambia por recrearla. */
function useEstable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: A) => ref.current(...args), []);
}

async function readJson(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function MobileProvider({ children }: { children: React.ReactNode }) {
  const primero = reproducibles[0] ?? null;
  // La lista empieza vacía: el audio se pide (URL firmada) solo cuando se pulsa play.
  const playlist = useAudioPlaylist({ sources: [], loop: "none", updateInterval: 250 });
  const status = useAudioPlaylistStatus(playlist);
  const statusRef = useRef(status);
  statusRef.current = status;
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [progress, setProgress] = useState<ProgressState>(emptyProgress);
  const [path, setPath] = useState<ListeningPath>(emptyPath);
  const [hydrated, setHydrated] = useState(false);
  const [sleepUntil, setSleepUntil] = useState<number | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [currentId, setCurrentId] = useState<string | null>(primero?.id ?? null);
  const [tieneActualGuardado, setTieneActualGuardado] = useState(false);
  /** Episodio cuyo audio está de verdad en la lista de reproducción. */
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [estadoAudio, setEstadoAudio] = useState<"inactivo" | "cargando" | "listo" | "error">("inactivo");
  const [errorAudio, setErrorAudio] = useState<ErrorAudio | null>(null);
  const cacheAudio = useRef(crearCacheAudio());
  /** Caducidad de la URL firmada de cada episodio de la lista nativa (las descargas locales no caducan). */
  const expirasRef = useRef(new Map<string, number>());
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const sesionRef = useRef<Sesion | null>(null);
  sesionRef.current = sesion;
  const [pendiente, setPendienteEstado] = useState<string | null>(null);
  const [pendienteEn, setPendienteEn] = useState<number | undefined>(undefined);
  /** Segundo pedido para un episodio que todavía no ha cargado. Al reintentar o entrar en la cuenta se vuelve a ese segundo. */
  const segundoPedido = useRef<{ id: string; segundo: number } | null>(null);
  const setPendiente = useCallback((id: string | null) => {
    setPendienteEstado(id);
    setPendienteEn(id && segundoPedido.current?.id === id ? segundoPedido.current.segundo : undefined);
    if (id) void AsyncStorage.setItem(CLAVE_PENDIENTE, id);
    else void AsyncStorage.removeItem(CLAVE_PENDIENTE);
  }, []);
  const [reproductorCerrado, setCerradoEstado] = useState(false);
  const cerradoRef = useRef(false);
  const fijarCerrado = useCallback((cerrado: boolean) => {
    if (cerradoRef.current === cerrado) return;
    cerradoRef.current = cerrado;
    setCerradoEstado(cerrado);
    if (cerrado) void AsyncStorage.setItem(CLAVE_CERRADO, "1");
    else void AsyncStorage.removeItem(CLAVE_CERRADO);
  }, []);
  const ids = useMemo(() => playableIds(catalog), []);
  const episode = (currentId ? episodiosPorId.get(currentId) : null) ?? primero;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loadToken = useRef(0);
  const ultimoTerminado = useRef<string | null>(null);
  const currentIdRef = useRef<string | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  currentIdRef.current = currentId;
  loadedIdRef.current = loadedId;
  /** Hasta que no suena, la posición del reproductor puede ser la del episodio anterior. */
  const playedSinceLoad = useRef(false);
  /** Búsqueda pedida que el reproductor aún no confirma: la barra y los tiempos la enseñan al momento. */
  const busquedaRef = useRef<Busqueda | null>(null);
  /** Play o pausa pedido que el reproductor aún no confirma: el icono cambia al momento. */
  const intencionRef = useRef<Intencion | null>(null);
  /** Posición real informada por el reproductor en el último render. */
  const tiempoRealRef = useRef(0);
  const [, setPulso] = useState(0);
  /** Vuelve a pintar cuando caduca una posición o un play optimista aunque el reproductor no mande nada. */
  const repintarEn = useCallback((ms: number) => {
    setPulso((n) => n + 1);
    setTimeout(() => setPulso((n) => n + 1), ms + 50);
  }, []);
  const sonandoAhora = useCallback(() => {
    const real = statusRef.current.playing;
    intencionRef.current = actualizarIntencion(intencionRef.current, real, Date.now());
    return sonandoMostrado(real, intencionRef.current);
  }, []);

  const fallar = useCallback((error: ErrorAudio) => {
    console.warn(`[audio] ${error}`);
    intencionRef.current = null;
    setErrorAudio(error);
    setEstadoAudio("error");
  }, []);

  // Cola de escucha: de dónde viene lo que suena. Manda siguiente y anterior.
  const [contexto, setContextoEstado] = useState<ContextoCola>(CONTEXTO_DEFECTO);
  const contextoRef = useRef(contexto);
  contextoRef.current = contexto;
  const colaIds = useMemo(() => construirCola(contexto, fuentesCola), [contexto]);
  const colaRef = useRef(colaIds);
  colaRef.current = colaIds;
  const fijarContexto = useCallback((siguienteContexto: ContextoCola) => {
    contextoRef.current = siguienteContexto;
    colaRef.current = construirCola(siguienteContexto, fuentesCola);
    setContextoEstado(siguienteContexto);
    void AsyncStorage.setItem(CLAVE_COLA, JSON.stringify(siguienteContexto));
  }, []);
  const posCola = Math.min(Math.max(contexto.pos ?? 0, 0), Math.max(colaIds.length - 1, 0));

  // Ventana nativa: [anterior?, actual, siguientes…] con URL firmada ya resuelta. Solo se añade al final
  // (insertar o quitar antes del actual reconstruye la lista y corta el audio).
  const ventanaRef = useRef<string[]>([]);
  const indiceEsperado = useRef(0);
  const cargadoEn = useRef(0);
  const ultimaPosicion = useRef({ id: "", t: 0, dur: 0 });

  const completado = useCallback((id: string) => Boolean(progressRef.current.episodes[id]?.completed), []);

  const metadatos = useCallback((id: string) => {
    const ep = episodiosPorId.get(id);
    const lang = settingsRef.current.uiLocale === "en" ? "en" : "es";
    const info = infoPaso(colaRef.current, contextoRef.current.pos ?? 0, completado);
    const obra = obraDeEpisodio(id);
    return {
      title: (lang === "en" ? ep?.tituloCorto?.en : ep?.tituloCorto?.es) || ep?.title || id,
      artist: textoContexto(contextoRef.current, info, lang, nombresCola, { palabra: "paso" }),
      albumTitle: `Audite${obra?.capitulos ? ` · ${obra.capitulos}` : ""}`,
      artworkUrl: obra ? uriDeObra(obraWebp(obra)) : undefined,
    };
  }, [completado]);

  /** Metadatos y botones de la pantalla de bloqueo. Hay que reenviarlos al cambiar la disponibilidad. */
  const refrescarBloqueo = useCallback(
    (indice: number) => {
      const id = ventanaRef.current[indice];
      if (!id) return;
      try {
        playlist.setActiveForLockScreen(true, metadatos(id), {
          showNextTrack: indice < ventanaRef.current.length - 1,
          showPreviousTrack: indice > 0,
          showSeekBackward: true,
          showSeekForward: true,
          seekBackwardIntervalSeconds: 15,
          seekForwardIntervalSeconds: 15,
        });
      } catch (error) {
        console.warn("[audio] pantalla de bloqueo", error);
      }
    },
    [metadatos, playlist],
  );

  /** expo-video reescribe la sesión compartida y la deja mezclable. Se fija de nuevo y se recupera Now Playing. */
  const reafirmarSesion = useCallback(() => {
    void setAudioModeAsync(MODO_AUDIO)
      .catch(() => undefined)
      .then(() => refrescarBloqueo(indiceEsperado.current));
  }, [refrescarBloqueo]);

  /** URL reproducible de un episodio: descarga local o URL firmada. null si no se puede. */
  const resolverUri = useCallback(async (id: string, archivos: Awaited<ReturnType<typeof leerDescargas>>, cache: CacheAudio): Promise<{ ok: true; uri: string } | { ok: false; error: ErrorAudio }> => {
    const ep = episodiosPorId.get(id);
    if (!ep) return { ok: false, error: "proximamente" };
    expirasRef.current.delete(id);
    const local = urisDeReproduccion(id, ep.segments.map((segment) => ({ id: segment.id, remoto: `${contentBase}${segment.publicPath}` })), archivos);
    if (local.origen === "local" && local.uris[0]) return { ok: true, uri: local.uris[0] };
    const resultado = await resolverAudio(id, { base: contentBase, token: await tokenAcceso(), fetch: (url, init) => fetch(url, init), cache });
    if (resultado.ok) expirasRef.current.set(id, resultado.expira);
    return resultado.ok ? { ok: true, uri: resultado.url } : { ok: false, error: resultado.error };
  }, []);

  /**
   * Añade al final de la lista nativa los siguientes que se puedan escuchar. Se detiene en el primero que falle.
   * Las ampliaciones van en fila: dos seguidas (al pasar rápido de episodio) no añaden la misma pista dos veces.
   * Lo que falta se calcula con la posición de la cola en el momento de añadir, no en el de pedirlo.
   */
  const filaAmpliar = useRef<Promise<void>>(Promise.resolve());
  const ampliarAhora = useCallback(
    async (token: number) => {
      const archivos = await leerDescargas();
      for (let vuelta = 0; vuelta < 4; vuelta += 1) {
        if (token !== loadToken.current) return;
        const queridos = () => planVentana(colaRef.current, contextoRef.current.pos ?? 0, grabado, 2).siguientes.map((v) => v.id);
        const id = faltanEnVentana(ventanaRef.current, indiceEsperado.current, queridos())[0];
        if (!id) return;
        const r = await resolverUri(id, archivos, cacheAudio.current);
        if (token !== loadToken.current || !r.ok) return;
        // Mientras se pedía la URL pudo cambiar el episodio: se añade solo si sigue faltando ese mismo.
        if (faltanEnVentana(ventanaRef.current, indiceEsperado.current, queridos())[0] !== id) continue;
        playlist.add({ uri: r.uri });
        ventanaRef.current = [...ventanaRef.current, id];
        refrescarBloqueo(indiceEsperado.current);
      }
    },
    [playlist, refrescarBloqueo, resolverUri],
  );
  const ampliarVentana = useCallback(
    (token: number) => {
      const tarea = filaAmpliar.current.then(() => ampliarAhora(token)).catch((error: unknown) => console.warn("[audio] ventana", error));
      filaAmpliar.current = tarea;
      return tarea;
    },
    [ampliarAhora],
  );

  const loadEpisode = useCallback(
    async (target: Episode, reproducir = true, segundo?: number) => {
      const token = ++loadToken.current;
      playedSinceLoad.current = false;
      ultimoTerminado.current = null;
      busquedaRef.current = null;
      setLoadedId(null);
      setErrorAudio(null);
      setEstadoAudio("cargando");
      try {
        playlist.pause();
      } catch {
        // Sin nada cargado todavía.
      }
      const [, archivos] = await Promise.all([setAudioModeAsync(MODO_AUDIO).catch(() => undefined), leerDescargas()]);
      if (token !== loadToken.current) return;
      const pos = posicionEn(colaRef.current, target.id, contextoRef.current.pos ?? 0);
      const plan = planVentana(colaRef.current, pos < 0 ? 0 : pos, grabado, 2);
      // El vecino anterior se resuelve a la vez que el actual. Si no está listo enseguida, el actual empieza sin él:
      // insertarlo después delante reconstruye la lista nativa en iOS y corta el audio.
      const previoP = plan.anterior ? resolverUri(plan.anterior.id, archivos, cacheAudio.current) : null;
      const actual = await resolverUri(target.id, archivos, cacheAudio.current);
      if (token !== loadToken.current) return;
      if (!actual.ok) {
        fallar(actual.error);
        return;
      }
      const previo = previoP ? await Promise.race([previoP, new Promise<null>((res) => setTimeout(() => res(null), ESPERA_ANTERIOR_MS))]) : null;
      if (token !== loadToken.current) return;
      try {
        playlist.clear();
        const ids: string[] = [];
        if (previo && previo.ok && plan.anterior) {
          playlist.add({ uri: previo.uri });
          ids.push(plan.anterior.id);
        }
        playlist.add({ uri: actual.uri });
        ids.push(target.id);
        ventanaRef.current = ids;
        indiceEsperado.current = ids.length - 1;
        cargadoEn.current = Date.now();
        if (ids.length > 1) playlist.skipTo(ids.length - 1);
        playlist.playbackRate = settingsRef.current.rate;
        const resume = resumePosition(progressRef.current.episodes[target.id], target.durationSeconds);
        const inicio = segundoDeArranque(segundo, resume, target.durationSeconds);
        if (inicio > 0) void playlist.seekTo(inicio);
        segundoPedido.current = null;
        // Hasta que el reproductor informe, la barra enseña el punto de partida y no la posición del episodio anterior.
        busquedaRef.current = nuevaBusqueda(inicio, Date.now());
        refrescarBloqueo(ids.length - 1);
        setLoadedId(target.id);
        if (reproducir) {
          reafirmarSesion();
          playlist.play();
          intencionRef.current = nuevaIntencion(true, Date.now());
        }
        void ampliarVentana(token);
      } catch (error) {
        console.warn("[audio] reproductor", error);
        fallar("reproductor");
      }
    },
    [ampliarVentana, fallar, playlist, refrescarBloqueo, resolverUri],
  );

  const renovarRef = useRef<(reproducir: boolean) => boolean>(() => false);
  const playEpisodeRef = useRef<(id: string) => void>(() => undefined);
  const reproducirEpisodio = useCallback(
    (id: string, opciones: { forzar?: boolean; contexto?: ContextoCola; pos?: number; reproducir?: boolean; segundo?: number } = {}) => {
      const target = episodiosPorId.get(id);
      if (!target) return;
      fijarCerrado(false);
      // El contexto: el que se pide, o el actual si el episodio está en su cola, o su libro.
      let ctx = opciones.contexto ?? contextoRef.current;
      let cola = opciones.contexto ? construirCola(opciones.contexto, fuentesCola) : colaRef.current;
      if (!opciones.contexto && !cola.includes(id)) {
        const libro = fuentesCola.rangos.find((r) => r.id === id)?.bookId ?? id.split("-")[0] ?? "gn";
        ctx = { tipo: "libro", id: libro };
        cola = construirCola(ctx, fuentesCola);
      }
      const pos = opciones.pos ?? posicionEn(cola, id, opciones.contexto ? opciones.contexto.pos ?? 0 : contextoRef.current.pos ?? 0);
      fijarContexto({ ...ctx, pos: pos < 0 ? 0 : pos });
      if (!opciones.forzar && target.id === currentIdRef.current && loadedIdRef.current === target.id) {
        if (opciones.segundo === undefined) {
          if (renovarRef.current(true)) return;
          reafirmarSesion();
          playlist.play();
          intencionRef.current = nuevaIntencion(true, Date.now());
          repintarEn(ESPERA_PLAY_MS);
          return;
        }
        // Con un segundo pedido se salta dentro de lo cargado. Si la URL ya caduca, se recarga abajo desde ese segundo.
        if (!necesitaRenovar(expirasRef.current.get(target.id), Date.now())) {
          ultimoTerminado.current = null;
          const inicio = segundoDeArranque(opciones.segundo, 0, target.durationSeconds);
          void playlist.seekTo(inicio);
          busquedaRef.current = nuevaBusqueda(inicio, Date.now());
          reafirmarSesion();
          playlist.play();
          intencionRef.current = nuevaIntencion(true, Date.now());
          repintarEn(ESPERA_PLAY_MS);
          return;
        }
      }
      const sinCargar = opciones.forzar && segundoPedido.current?.id === target.id ? segundoPedido.current.segundo : undefined;
      const segundo = opciones.segundo ?? sinCargar;
      segundoPedido.current = segundo === undefined ? null : { id: target.id, segundo };
      currentIdRef.current = target.id;
      setCurrentId(target.id);
      setTieneActualGuardado(true);
      void AsyncStorage.setItem(STORAGE_KEYS.current, target.id);
      // En la app escuchar pide cuenta, también lo gratis: sin sesión no se pide audio.
      if (decidirReproduccion({ id: target.id, grabado: true, haySesion: Boolean(sesionRef.current) }) === "cuenta") {
        loadToken.current += 1;
        setLoadedId(null);
        setPendiente(target.id);
        setErrorAudio("entrar");
        setEstadoAudio("error");
        return;
      }
      if (!tieneAudioEn(settingsRef.current.audioLocale)) {
        loadToken.current += 1;
        setLoadedId(null);
        setErrorAudio("idioma");
        setEstadoAudio("error");
        return;
      }
      setEstadoAudio("cargando");
      setErrorAudio(null);
      void loadEpisode(target, opciones.reproducir ?? true, segundo);
    },
    [fijarCerrado, fijarContexto, loadEpisode, playlist, repintarEn, setPendiente],
  );
  playEpisodeRef.current = (id) => reproducirEpisodio(id);

  /** Si la URL firmada ya cargada caduca pronto, recarga el episodio con una nueva (la posición se recupera del avance). */
  renovarRef.current = (reproducir) => {
    const actualId = loadedIdRef.current;
    if (!actualId) return false;
    const ahora = Date.now();
    const ventana = ventanaRef.current;
    const actualCaduca = necesitaRenovar(expirasRef.current.get(actualId), ahora);
    // Sonando solo se interrumpe si la actual está a punto de fallar; en pausa se renueva también la de los vecinos.
    const algunaCaduca = !status.playing && ventana.some((id) => necesitaRenovar(expirasRef.current.get(id), ahora));
    if (!actualCaduca && !algunaCaduca) return false;
    reproducirEpisodio(actualId, { forzar: true, reproducir });
    return true;
  };

  // Al volver de segundo plano o de la pantalla de bloqueo, antes de que el usuario pulse nada.
  useEffect(() => {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const aviso = AppState.addEventListener("change", (estado) => {
      if (temporizador) clearTimeout(temporizador);
      if (estado === "active") renovarRef.current(statusRef.current.playing);
      // El avance se guarda cada pocos segundos: al salir se guarda el punto exacto.
      else guardarAvanceRef.current();
      if (!debeReafirmarSesion({ estadoApp: estado, sonando: statusRef.current.playing })) return;
      reafirmarSesion();
      if (estado !== "active") temporizador = setTimeout(reafirmarSesion, REAFIRMAR_MS);
    });
    return () => {
      aviso.remove();
      if (temporizador) clearTimeout(temporizador);
    };
  }, [reafirmarSesion]);

  /**
   * Cambio de pista: el nativo cambió solo (pantalla de bloqueo o fin natural) o la app acaba de pedir
   * siguiente o anterior (`posConocida`). Pone al día cola, episodio y pantalla de bloqueo al momento.
   */
  const cambioNativo = useCallback(
    (id: string, indice: number, previo: number, posConocida?: number) => {
      const viejo = ultimaPosicion.current;
      if (viejo.id && viejo.dur > 0 && viejo.t >= viejo.dur - 8) {
        setProgress((current) => {
          const next = recordListen(current, viejo.id, viejo.dur, viejo.dur, "ended", new Date().toISOString());
          void AsyncStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(next));
          progressRef.current = next;
          return next;
        });
      }
      const cola = colaRef.current;
      const desde = contextoRef.current.pos ?? 0;
      let pos = posConocida != null && cola[posConocida] === id ? posConocida : -1;
      if (pos >= 0) {
        // Ya se sabe dónde está en la cola.
      } else if (indice > previo) {
        for (let i = desde + 1; i < cola.length; i += 1) if (cola[i] === id) { pos = i; break; }
      } else {
        for (let i = desde - 1; i >= 0; i -= 1) if (cola[i] === id) { pos = i; break; }
      }
      if (pos < 0) pos = Math.max(posicionEn(cola, id, desde), 0);
      fijarContexto({ ...contextoRef.current, pos });
      currentIdRef.current = id;
      loadedIdRef.current = id;
      setCurrentId(id);
      setLoadedId(id);
      setTieneActualGuardado(true);
      void AsyncStorage.setItem(STORAGE_KEYS.current, id);
      playedSinceLoad.current = true;
      busquedaRef.current = null;
      setErrorAudio(null);
      setEstadoAudio("listo");
      refrescarBloqueo(indice);
      void ampliarVentana(loadToken.current);
    },
    [ampliarVentana, fijarContexto, refrescarBloqueo],
  );

  // Recuento para volver a mirar el índice nativo cuando termina la calma tras una carga o un cambio pedido.
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const ventana = ventanaRef.current;
    if (!loadedIdRef.current) return;
    const indice = status.currentIndex;
    if (!cambioNativoValido({ indice, pistasNativas: status.trackCount, ventana, esperado: indiceEsperado.current })) return;
    // Justo después de cargar o de pedir un cambio llegan estados viejos del nativo: se espera y se vuelve a mirar.
    const falta = CALMA_CAMBIO_MS - (Date.now() - cargadoEn.current);
    if (falta > 0) {
      const espera = setTimeout(() => setRevision((n) => n + 1), falta + 20);
      return () => clearTimeout(espera);
    }
    const previo = indiceEsperado.current;
    indiceEsperado.current = indice;
    cambioNativo(ventana[indice]!, indice, previo);
  }, [cambioNativo, revision, status.currentIndex, status.trackCount]);

  useEffect(() => {
    void setAudioModeAsync(MODO_AUDIO);
  }, []);
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    let active = true;
    void (async () => {
      const [storedSettings, storedProgress, storedPath, storedCurrent, storedCola, storedCerrado] = await Promise.all([
        readJson(STORAGE_KEYS.settings),
        readJson(STORAGE_KEYS.progress),
        readJson(STORAGE_KEYS.path),
        AsyncStorage.getItem(STORAGE_KEYS.current),
        readJson(CLAVE_COLA),
        AsyncStorage.getItem(CLAVE_CERRADO),
      ]);
      if (!active) return;
      const nextSettings = parseSettings(storedSettings);
      if (!nextSettings.localeElegido) {
        const idioma = idiomaDeEtiqueta(getLocales()[0]?.languageTag ?? null);
        if (idioma && esIdiomaInterfaz(idioma)) nextSettings.uiLocale = idioma;
      }
      const rangos = catalog.rangos ?? [];
      const nextProgress = migrarProgreso(parseProgress(storedProgress), rangos);
      const nextPath = sanitizePath(migrarCamino(parsePath(storedPath), rangos), ids, new Date().toISOString());
      const actualGuardado = parseEpisodioActual(storedCurrent, ids, null);
      const actualId = actualGuardado ?? (primero?.id ?? null);
      setTieneActualGuardado(Boolean(actualGuardado));
      progressRef.current = nextProgress;
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      setProgress(nextProgress);
      setPath(nextPath);
      setCurrentId(actualId);
      const guardada = parseContexto(storedCola, { tipo: "camino", id: nextSettings.caminoActivo || "biblia" });
      contextoRef.current = guardada;
      colaRef.current = construirCola(guardada, fuentesCola);
      setContextoEstado(guardada);
      // Si ya se pidió reproducir algo mientras se leía, manda eso.
      if (storedCerrado === "1" && loadToken.current === 0) fijarCerrado(true);
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [fijarCerrado, ids, primero]);

  useEffect(() => {
    const remoto = supabaseApp();
    if (!remoto) return;
    const aSesion = (datos: { user: { id: string; email?: string | null } } | null): Sesion | null =>
      datos ? { userId: datos.user.id, email: datos.user.email ?? null, proveedor: "correo" } : null;
    let vivo = true;
    void remoto.auth.getSession().then(({ data }) => {
      if (vivo) setSesion(aSesion(data.session));
    });
    const { data: suscripcion } = remoto.auth.onAuthStateChange((_evento, datos) => setSesion(aSesion(datos)));
    void AsyncStorage.getItem(CLAVE_PENDIENTE).then((id) => {
      if (vivo && id) setPendienteEstado(id);
    });
    return () => {
      vivo = false;
      suscripcion.subscription.unsubscribe();
    };
  }, []);

  const cargado = Boolean(episode) && loadedId === episode?.id;
  // Cada episodio tiene un solo segmento; el índice de la lista nativa es el de la ventana, no el del segmento.
  const index = 0;
  const ahoraMs = Date.now();
  const tiempoReal = episode && cargado ? (episode.segments[index]?.startSeconds ?? 0) + status.currentTime : episode ? resumePosition(progress.episodes[episode.id], episode.durationSeconds) : 0;
  tiempoRealRef.current = tiempoReal;
  busquedaRef.current = cargado ? actualizarBusqueda(busquedaRef.current, tiempoReal, ahoraMs) : null;
  intencionRef.current = actualizarIntencion(intencionRef.current, status.playing, ahoraMs);
  // Lo que se enseña: la posición buscada y el play o pausa pedidos mientras el reproductor no los confirma.
  const globalTime = posicionMostrada(tiempoReal, busquedaRef.current);
  const sonando = sonandoMostrado(status.playing, intencionRef.current);
  // El avance se guarda cada INTERVALO_PROGRESO_S segundos y no cada segundo: cambiar `progress` repinta las pantallas.
  const tramoProgreso = Math.floor(globalTime / INTERVALO_PROGRESO_S);
  if (episode && cargado) ultimaPosicion.current = { id: episode.id, t: globalTime, dur: episode.durationSeconds };

  // Reloj aparte: solo lo que enseña el tiempo se repinta 4 veces por segundo.
  const reloj = useRef(crearReloj()).current;
  useLayoutEffect(() => {
    reloj.set(globalTime);
  });

  useEffect(() => {
    if (status.playing) reafirmarSesion();
  }, [status.playing, reafirmarSesion]);
  // Hasta que suena, el reproductor puede informar 0: guardar entonces borraría la posición de la que se parte.
  useEffect(() => {
    if (status.playing && loadedId) playedSinceLoad.current = true;
  }, [status.playing, loadedId]);

  useEffect(() => {
    if (!hydrated || !episode || !cargado || !playedSinceLoad.current) return;
    const completed = !status.playing && status.didJustFinish && index === episode.segments.length - 1;
    setProgress((current) => {
      const next = recordListen(
        current,
        episode.id,
        globalTime,
        episode.durationSeconds,
        completed ? "ended" : status.playing ? "playing" : "paused",
        new Date().toISOString(),
      );
      void AsyncStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(next));
      return next;
    });
    // Se guarda cada pocos segundos, al pausar y al terminar. globalTime es el del render que cruzó el tramo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, cargado, episode?.id, index, status.didJustFinish, status.playing, tramoProgreso]);

  /** Guarda ya el punto exacto del episodio cargado (al ir a segundo plano). */
  const guardarAvanceRef = useRef(() => undefined as void);
  guardarAvanceRef.current = () => {
    const ultima = ultimaPosicion.current;
    if (!hydrated || !ultima.id || ultima.id !== loadedIdRef.current || !playedSinceLoad.current) return;
    setProgress((current) => {
      const next = recordListen(current, ultima.id, ultima.t, ultima.dur, statusRef.current.playing ? "playing" : "paused", new Date().toISOString());
      void AsyncStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    if (estadoAudio !== "cargando" || loadedId !== episode?.id) return;
    if (status.playing) setEstadoAudio("listo");
  }, [estadoAudio, loadedId, episode?.id, status.playing]);

  useEffect(() => {
    if (estadoAudio !== "cargando") return;
    const espera = setTimeout(() => fallar("reproductor"), 15000);
    return () => clearTimeout(espera);
  }, [estadoAudio, fallar, currentId]);

  // Si al terminar no hay siguiente en la lista nativa (no se pudo preparar), se intenta cargar el siguiente de la cola.
  useEffect(() => {
    if (!episode || !cargado || !status.didJustFinish || status.playing) return;
    if (status.currentIndex < ventanaRef.current.length - 1 || ultimoTerminado.current === episode.id) return;
    ultimoTerminado.current = episode.id;
    const v = vecino(colaRef.current, contextoRef.current.pos ?? 0, 1, grabado);
    if (!v) return;
    if (decidirReproduccion({ id: v.id, grabado: true, haySesion: Boolean(sesionRef.current) }) !== "play") return;
    reproducirEpisodio(v.id, { pos: v.pos });
  }, [cargado, episode, reproducirEpisodio, status.currentIndex, status.didJustFinish, status.playing]);

  const updateSettings = (patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      void AsyncStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(next));
      return next;
    });
  };

  const writePath = (next: ListeningPath) => {
    setPath(next);
    void AsyncStorage.setItem(STORAGE_KEYS.path, JSON.stringify(next));
  };

  useEffect(() => {
    if (!sleepUntil) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (sleepHasElapsed(sleepUntil, now)) {
        playlist.pause();
        setSleepUntil(null);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [playlist, sleepUntil]);

  useEffect(() => {
    if (!hydrated || !status.playing) return;
    setProgress((current) => {
      const listenedOn = recordListeningDay(current.listenedOn ?? [], localIsoDate(new Date()));
      if (listenedOn === current.listenedOn) return current;
      const next = { ...current, listenedOn };
      void AsyncStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(next));
      return next;
    });
  }, [hydrated, status.playing]);

  const seekGlobal = useCallback(
    (seconds: number) => {
      if (!episode) return;
      const destino = limitar(seconds, 0, episode.durationSeconds);
      if (loadedIdRef.current === episode.id) {
        playedSinceLoad.current = true;
        busquedaRef.current = nuevaBusqueda(destino, Date.now());
        repintarEn(ESPERA_BUSQUEDA_MS);
      }
      void playlist.seekTo(destino);
    },
    [playlist, episode, repintarEn],
  );

  /** Salto relativo. Parte de la búsqueda pendiente, así varios toques seguidos de ±15 s se suman. */
  const seekBy = useCallback(
    (delta: number) => {
      if (!episode) return;
      const real = tiempoRealRef.current;
      const pendiente = actualizarBusqueda(busquedaRef.current, real, Date.now());
      seekGlobal(destinoDeSalto(real, pendiente, delta, episode.durationSeconds));
    },
    [episode, seekGlobal],
  );

  /**
   * Paso inmediato a un vecino que ya está en la lista nativa. Se usa el índice esperado y no `status.currentIndex`
   * (que llega hasta 250 ms tarde): así dos pasos seguidos avanzan dos episodios y no repiten ni recargan el mismo.
   * Cola, episodio y barra se ponen al día en el acto, sin esperar al nativo.
   */
  const pasar = (dir: 1 | -1): "hecho" | "sin-vecino" => {
    const paso = decidirPaso({ cola: colaRef.current, pos: contextoRef.current.pos ?? 0, ventana: ventanaRef.current, indiceEsperado: indiceEsperado.current, cargado: Boolean(loadedIdRef.current), dir, grabado });
    if (!paso) return "sin-vecino";
    if (paso.tipo === "ventana") {
      const previo = indiceEsperado.current;
      indiceEsperado.current = paso.destino;
      cargadoEn.current = Date.now();
      try {
        if (dir === 1) playlist.next();
        else playlist.previous();
        cambioNativo(paso.id, paso.destino, previo, paso.pos);
        // Retoma donde se dejó, como al cargarlo. Hasta que el nativo lo confirme, la barra no enseña el tiempo del anterior.
        const destinoEp = episodiosPorId.get(paso.id);
        const resume = destinoEp ? resumePosition(progressRef.current.episodes[paso.id], destinoEp.durationSeconds) : 0;
        if (resume > 0) void playlist.seekTo(resume);
        busquedaRef.current = nuevaBusqueda(resume, Date.now());
        reafirmarSesion();
        playlist.play();
        intencionRef.current = nuevaIntencion(true, Date.now());
        repintarEn(ESPERA_BUSQUEDA_MS);
        return "hecho";
      } catch (error) {
        console.warn("[audio] cambio de pista", error);
        indiceEsperado.current = previo;
      }
    }
    reproducirEpisodio(paso.id, { pos: paso.pos, forzar: true });
    return "hecho";
  };

  const siguienteCola = useEstable(() => {
    pasar(1);
  });

  const anteriorCola = useEstable((opciones?: { directo?: boolean }) => {
    // Como en un reproductor de música: pasados unos segundos, «anterior» vuelve al principio.
    if (!opciones?.directo && loadedIdRef.current && posicionMostrada(tiempoRealRef.current, busquedaRef.current) > 3) {
      seekGlobal(0);
      return;
    }
    if (pasar(-1) === "sin-vecino") seekGlobal(0);
  });

  // Funciones estables: el valor del contexto solo cambia cuando cambia algo que se pinta.
  const actualizarAjustes = useEstable(updateSettings);
  const anadirEpisodio = useEstable((id: string) => writePath(addToPath(path, id, ids, new Date().toISOString()).path));
  const quitarEpisodio = useEstable((id: string) => writePath(removeFromPath(path, id, new Date().toISOString()).path));
  const irAPos = useEstable((pos: number) => {
    const id = colaRef.current[pos];
    if (id) reproducirEpisodio(id, { pos });
  });
  const playEpisode = useEstable((id: string, opciones?: { contexto?: ContextoCola; pos?: number }) => reproducirEpisodio(id, opciones));
  const reintentar = useEstable(() => {
    if (episode) reproducirEpisodio(episode.id, { forzar: true });
  });
  const toggle = useEstable(() => {
    if (!episode) return;
    if (!cargado) {
      reproducirEpisodio(episode.id, { forzar: true });
      return;
    }
    // El icono cambia al momento. Se lee lo pedido y no el render, así dos toques rápidos no se pisan.
    if (sonandoAhora()) {
      intencionRef.current = nuevaIntencion(false, Date.now());
      playlist.pause();
      repintarEn(ESPERA_PLAY_MS);
    } else if (!renovarRef.current(true)) {
      intencionRef.current = nuevaIntencion(true, Date.now());
      reafirmarSesion();
      playlist.play();
      repintarEn(ESPERA_PLAY_MS);
    }
  });
  const saltarRelativo = useEstable(seekBy);
  const buscar = useEstable((seconds: number) => seekGlobal(seconds));
  const reiniciar = useEstable(() => seekGlobal(0));
  const fijarVelocidad = useEstable((rate: PlaybackRate) => {
    playlist.playbackRate = rate;
    updateSettings({ rate });
  });
  const fijarSueno = useEstable((minutes: SleepMinutes | null) => setSleepUntil(minutes ? sleepDeadline(minutes, Date.now()) : null));
  const tiempoActual = useEstable(() => reloj.get());
  const cerrarReproductor = useEstable(() => {
    // Al acabar el último episodio el nativo puede informar 0: ese valor no pisa lo guardado.
    if (ultimaPosicion.current.t > 0) guardarAvanceRef.current();
    // Invalida las cargas y ampliaciones a medias: al terminar no arrancan el audio ni tocan la lista.
    loadToken.current += 1;
    loadedIdRef.current = null;
    ventanaRef.current = [];
    indiceEsperado.current = 0;
    playedSinceLoad.current = false;
    busquedaRef.current = null;
    intencionRef.current = nuevaIntencion(false, Date.now());
    setLoadedId(null);
    setErrorAudio(null);
    setEstadoAudio("inactivo");
    // Lo que esperaba a tener cuenta tampoco arranca solo después de cerrar.
    if (pendiente) setPendiente(null);
    fijarCerrado(true);
    try {
      playlist.pause();
      playlist.clear();
      playlist.clearLockScreenControls();
    } catch (error) {
      console.warn("[audio] cerrar", error);
    }
  });

  const daily = useMemo(
    () => dailyListening({ path, progress, playableIds: ids, durations: duraciones, plannedMinutes: settings.dailyMinutes }),
    [ids, path, progress, settings.dailyMinutes],
  );
  const sleepLabel = formatSleepRemaining(sleepUntil == null ? null : Math.max(0, sleepUntil - clock));

  const value = useMemo<MobileLibrary>(
    () => ({
      catalog,
      settings,
      progress,
      path,
      hydrated,
      daily,
      tiempoActual,
      playing: sonando,
      updateSettings: actualizarAjustes,
      addEpisode: anadirEpisodio,
      removeEpisode: quitarEpisodio,
      sesion,
      pendiente,
      setPendiente,
      pendienteEn,
      currentEpisode: episode,
      cargadoId: loadedId,
      tieneActualGuardado,
      estadoAudio,
      errorAudio,
      contexto,
      colaIds,
      posCola,
      siguiente: siguienteCola,
      anterior: anteriorCola,
      irAPos,
      playEpisode,
      reintentar,
      toggle,
      seekBy: saltarRelativo,
      seek: buscar,
      restart: reiniciar,
      setRate: fijarVelocidad,
      setSleep: fijarSueno,
      sleepLabel,
      reproductorCerrado,
      cerrarReproductor,
    }),
    // Las funciones son estables (useEstable). Aquí solo entra lo que se pinta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, progress, path, hydrated, daily, sonando, sesion, pendiente, episode, loadedId, tieneActualGuardado, estadoAudio, errorAudio, contexto, colaIds, posCola, sleepLabel, reproductorCerrado],
  );

  return (
    <RelojContext.Provider value={reloj}>
      <MobileContext.Provider value={value}>{children}</MobileContext.Provider>
    </RelojContext.Provider>
  );
}
