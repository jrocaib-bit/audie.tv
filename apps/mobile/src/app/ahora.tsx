import { PLAYBACK_RATES, SLEEP_CHOICES, frameAt, idiomaContenido, textosPanel } from "@audite/domain";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bucleDe, medidasHueco } from "../bucles";
import { vecino } from "../cola";
import { infoEpisodio } from "../hoy";
import { BucleCuadro } from "../bucle-cuadro";
import { LibrosDelEpisodio } from "../libros/recomendados";
import { baseDeContenido } from "../entorno";
import { fuenteDeObra } from "../obras-bundle";
import { dark, fonts } from "../theme";
import { textoErrorAudio, tx } from "../textos";
import { Boton, Chip } from "../ui/Basicos";
import { ALTO_FILA_ROTULO, MARGEN_BAJO_ROTULO, MARGEN_SOBRE_ROTULO, altoMaxCarrusel } from "../ui/ahora-layout";
import { Carrusel } from "../ui/Carrusel";
import { Icono } from "../ui/Icono";
import { ObraMarco } from "../ui/ObraMarco";
import { Pulsable } from "../ui/Pulsable";
import { Scrubber } from "../ui/Scrubber";
import { useMovimientoReducido, useTema } from "../ui/tema";
import { useComentario } from "../ui/useComentario";
import { ProgressBar } from "../ui/ProgressBar";
import { useCola } from "../ui/useCola";
import { useContextoCatalogo, useEpisodioCargado } from "../ui/useHoy";
import { supabaseApp } from "../auth";
import { PanelTextoApp } from "../panel-texto";
import { cargarTexto, type CargaTexto } from "../texto";
import { obraCompleta } from "../sala-espacios";
import { useDelTiempo, useTiempo } from "../state";
import { cierraAlSoltar, esDeslizarAbajo } from "../reproductor";

const c = dark;
/** Píxeles del cuadro vecino que asoman a cada lado del carrusel. */
const ASOMA = 12;

type Cargado = NonNullable<ReturnType<typeof useEpisodioCargado>>;

export default function NowPlaying() {
  const { library } = useTema();
  const cargado = useEpisodioCargado();
  const pedido = useLocalSearchParams<{ e?: string }>().e;
  useEffect(() => {
    if (pedido && pedido !== library.currentEpisode?.id && library.hydrated) library.playEpisode(pedido);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido, library.hydrated]);
  const episode = library.currentEpisode;
  if (!episode || !cargado) return null;
  return <PantallaAhora cargado={cargado} />;
}

/**
 * La pantalla no lee el reloj: solo lo leen la barra, el subtítulo y el texto sincronizado.
 * Así el fondo desenfocado, el carrusel y «Libros» no se repintan 4 veces por segundo.
 */
function PantallaAhora({ cargado }: { cargado: Cargado }) {
  const { library, lang } = useTema();
  const episode = cargado.episodio;
  const t = tx(lang);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ventana = useWindowDimensions();
  const cola = useCola();
  const base = useContextoCatalogo();
  const [sleepIdx, setSleepIdx] = useState(-1);
  const [verLectura, setVerLectura] = useState(false);
  const [huecoAlto, setHuecoAlto] = useState(0);
  // Obra limpia: sin subtítulo, panel de lectura, ficha de la cola ni libros. Los controles y los errores se quedan.
  const { oculto: limpia, alternar: alternarComentario, mostrar: mostrarComentario } = useComentario("reproductor");
  const textoEpisodio = useTextoEpisodio(episode.id, idiomaContenido(lang));
  const cerrar = useDeslizarParaCerrar(() => router.back());

  // La obra del momento cambia pocas veces por episodio: solo entonces se repinta.
  const { cues, captions, artworks } = library.catalog;
  const artworkId = useDelTiempo((s) => frameAt(cues, captions, s, true).artworkId);
  const artwork = artworkId ? artworks.find((item) => item.id === artworkId) ?? null : null;
  const bucle = useMemo(() => bucleDe(episode.id), [episode.id]);
  const srcPortada = artwork ? artwork.publicPath : cargado.info.src;
  // Algunas portadas son un detalle apaisado. Con la obra limpia se enseña la pieza entera, como en La sala.
  const completa = limpia ? obraCompleta(srcPortada) : null;
  const src = completa?.src ?? srcPortada;
  const poster = artwork ? `${baseDeContenido()}${artwork.publicPath}` : "";
  const alt = `${artwork?.title[lang] ?? ""}. ${artwork?.artist[lang] ?? ""}`.trim();
  const hayTexto = library.catalog.captions.length > 0;
  const conSubtitulo = library.settings.captions && !limpia;
  const hayLectura = textoEpisodio.carga.tipo !== "apagado" && textoEpisodio.carga.tipo !== "cargando";
  const rotuloLectura = textosPanel(lang).titulo;
  const leyendo = hayLectura && verLectura && !limpia;

  // El hueco medido manda; hasta que llega, se reserva cabecera, área segura y controles a dos líneas.
  const maxAlto = huecoAlto > 0 ? huecoAlto : altoMaxCarrusel({ height: ventana.height, top: insets.top, bottom: insets.bottom });
  // Un poco más estrecha que la pantalla: el vecino asoma ~12 px a cada lado (pista del swipe).
  // Con la obra limpia no asoma: la obra ocupa todo el ancho.
  const maxAncho = ventana.width - 2 * (limpia ? 10 : ASOMA + 14);
  const ratio = completa?.ratio ?? cargado.info.ratio;
  let anchoObra = Math.min(maxAncho, maxAlto * ratio);
  let altoObra = anchoObra / ratio;
  if (bucle && (bucle.poster || poster)) {
    const caja = medidasHueco(bucle.aspect, maxAncho + 44, maxAlto / 0.7);
    anchoObra = Math.min(caja.width, maxAncho);
    altoObra = anchoObra === caja.width ? caja.height : caja.height * (anchoObra / caja.width);
  }
  if (altoObra > maxAlto) {
    anchoObra *= maxAlto / altoObra;
    altoObra = maxAlto;
  }

  const previo = vecino(cola.ids, cola.pos, -1, cola.grabado);
  const proximo = vecino(cola.ids, cola.pos, 1, cola.grabado);
  const ids = [previo?.id, episode.id, proximo?.id].filter((x): x is string => Boolean(x));
  const clavesIds = ids.join("|");
  const centro = previo ? 1 : 0;
  // Deslizar la obra: a la izquierda el siguiente y a la derecha el anterior, siempre el episodio vecino.
  const vivo = useRef({ centro, library });
  vivo.current = { centro, library };
  const onCambia = useCallback((i: number) => {
    const { centro: c0, library: lib } = vivo.current;
    if (i > c0) lib.siguiente();
    else if (i < c0) lib.anterior({ directo: true });
  }, []);
  const conBucle = Boolean(bucle && (bucle.poster || poster));
  const render = useCallback(
    (i: number, activo: boolean) => {
      if (!activo) {
        const info = infoEpisodio(ids[i]!, base);
        const a = Math.min(maxAncho, altoObra * info.ratio);
        return (
          <View style={{ flex: 1, alignItems: i < centro ? "flex-end" : "flex-start", justifyContent: "center" }}>
            <ObraMarco src={info.src} style={{ width: a, height: a / info.ratio, borderRadius: 14 }} />
          </View>
        );
      }
      // Tocar la obra oculta o enseña el comentario. Deslizar el carrusel cancela el toque.
      return (
        <Pressable accessible={false} onPress={alternarComentario} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <CrecerSuave alto={altoObra} clave={episode.id}>
          {bucle && conBucle ? (
            <View style={{ width: anchoObra, height: altoObra, borderRadius: 16, overflow: "hidden" }}>
              <BucleCuadro bucle={bucle} poster={bucle.poster || poster} alt={bucle.alt || alt} />
            </View>
          ) : (
            <View style={{ width: anchoObra, height: altoObra, borderRadius: 14, overflow: "hidden", backgroundColor: "#0C0B09", shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 }}>
              <Image source={fuenteDeObra(src)} resizeMode="contain" accessibilityLabel={alt || cargado.info.titulo} style={StyleSheet.absoluteFill} />
            </View>
          )}
          </CrecerSuave>
        </Pressable>
      );
    },
    // ids va como clavesIds: el arreglo se rehace en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clavesIds, base, maxAncho, altoObra, anchoObra, centro, bucle, conBucle, poster, alt, src, cargado.info.titulo, alternarComentario, episode.id],
  );
  const error = library.errorAudio;
  const cargando = library.estadoAudio === "cargando";
  const ciclarVelocidad = () => {
    const i = PLAYBACK_RATES.indexOf(library.settings.rate);
    library.setRate(PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length]!);
  };
  const ciclarSueno = () => {
    const siguiente = sleepIdx + 1 >= SLEEP_CHOICES.length ? -1 : sleepIdx + 1;
    setSleepIdx(siguiente);
    library.setSleep(siguiente < 0 ? null : SLEEP_CHOICES[siguiente]!);
  };
  const sueno = library.sleepLabel ?? t.temporizador;

  const mensaje = textoErrorAudio(error, t);
  const accion =
    error === "entrar"
      ? { texto: t.entrar, ir: () => { library.setPendiente(episode.id); router.push("/cuenta"); } }
      : error === "premium"
        ? { texto: t.premium, ir: () => router.push("/suscripcion") }
        : error === "proximamente" || error === "idioma"
          ? null
          : { texto: t.reintentar, ir: () => library.reintentar() };

  return (
    <View style={{ flex: 1, backgroundColor: c.gallery }}>
      <FondoObra src={src} />
      <View {...cerrar.panHandlers} style={{ zIndex: 2, elevation: 16, shadowOpacity: 0, shadowColor: "transparent", paddingTop: insets.top + MARGEN_SOBRE_ROTULO, paddingHorizontal: 12, paddingBottom: MARGEN_BAJO_ROTULO, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pulsable onPress={() => router.back()} label={t.cerrar} hitSlop={8} escala={0.9} style={{ width: 48, height: ALTO_FILA_ROTULO, alignItems: "center", justifyContent: "center" }}>
          <Icono nombre="abajo" size={30} color={c.ink} />
        </Pulsable>
        <Text style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, letterSpacing: 1.4, textTransform: "uppercase" }}>{t.ahora}</Text>
        <Pulsable onPress={() => router.push("/creditos")} label={t.creditos} hitSlop={8} escala={0.9} style={{ width: 48, height: ALTO_FILA_ROTULO, alignItems: "center", justifyContent: "center" }}>
          <Icono nombre="info" size={24} color={c.muted} />
        </Pulsable>
      </View>

      <View style={{ flex: 1, paddingBottom: insets.bottom + 12, overflow: "hidden" }}>
        {leyendo ? (
          <View style={{ flex: 1, minHeight: 220, marginHorizontal: 12, borderRadius: 18, overflow: "hidden" }}>
            <PanelEnVivo
              carga={textoEpisodio.carga}
              uiLocale={lang}
              onSaltar={library.seek}
              reducirMovimiento={library.settings.reduceMotion}
              onEntrar={() => { library.setPendiente(episode.id); router.push("/cuenta"); }}
              onSuscribir={() => router.push("/suscripcion")}
              onReintentar={textoEpisodio.reintentar}
            />
          </View>
        ) : (
        <View
          onLayout={(e) => {
            const alto = Math.round(e.nativeEvent.layout.height);
            setHuecoAlto((prev) => (Math.abs(prev - alto) > 1 ? alto : prev));
          }}
          style={{ flex: 1, minHeight: 80, justifyContent: "center", overflow: "hidden" }}
        >
        <Carrusel
          n={ids.length}
          indice={centro}
          vista={ventana.width}
          ancho={maxAncho}
          alto={altoObra}
          separacion={14}
          clave={episode.id}
          onCambia={onCambia}
          render={render}
        />
        </View>
        )}

        <View style={{ gap: 16 }}>
        <View style={{ paddingLeft: 24, paddingRight: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text numberOfLines={limpia ? 1 : 2} style={{ color: c.ink, fontFamily: fonts.serif, fontSize: 30, lineHeight: 34 }}>{cargado.info.titulo}</Text>
            <Text numberOfLines={1} style={{ color: c.muted, fontFamily: fonts.sans, fontSize: 15 }}>{[cargado.info.libro, cargado.info.capitulos].filter(Boolean).join(" · ")}</Text>
          </View>
          <Pulsable onPress={alternarComentario} label={limpia ? t.verComentario : t.ocultarComentario} escala={0.9} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre={limpia ? "oculto" : "ojo"} size={24} color={limpia ? c.accent : c.muted} />
          </Pulsable>
        </View>

        {limpia ? null : (
        <Animated.View entering={FadeIn} exiting={FadeOut.duration(160)}>
        <Pulsable onPress={() => router.push("/cola")} label={`${t.aContinuacion}. ${cola.largo}`} escala={0.98} style={{ marginHorizontal: 20, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, gap: 8, backgroundColor: "rgba(244,236,226,0.07)" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.medium, fontSize: 14 }}>{cola.largo}</Text>
            <Icono nombre="chevron" size={16} color={c.muted} />
          </View>
          <ProgressBar fraccion={cola.info.fraccion} color={c.accent} pista="rgba(244,236,226,0.16)" alto={4} />
        </Pulsable>
        </Animated.View>
        )}

        {library.settings.captions && !error && !limpia ? <SubtituloEnVivo /> : null}

        {error ? (
          <View style={{ paddingHorizontal: 24, gap: 14, alignItems: "stretch" }}>
            <View style={{ minHeight: 76, borderRadius: 24, padding: 20, justifyContent: "center", backgroundColor: "rgba(244,236,226,0.07)" }}>
              <Text accessibilityRole="alert" style={{ color: c.ink, fontFamily: fonts.serif, fontSize: 24 }}>{mensaje}</Text>
            </View>
            {accion ? <Boton c={c} texto={accion.texto} onPress={accion.ir} /> : null}
          </View>
        ) : (
          <>
            {/* Por encima de lo anterior: la etiqueta del arrastre sube sobre el hueco y no queda tapada. */}
            <View style={{ paddingHorizontal: 24, zIndex: 3, elevation: 3 }}>
              <ScrubberEnVivo maximo={episode.durationSeconds} onBuscar={library.seek} etiqueta={t.posicion} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Pulsable onPress={library.anterior} disabled={!cola.hayAnterior} label={t.anteriorEp} haptica escala={0.88} style={{ width: 48, height: 56, alignItems: "center", justifyContent: "center", opacity: cola.hayAnterior ? 1 : 0.3 }}>
                <Icono nombre="anterior" size={28} color={c.ink} />
              </Pulsable>
              <Pulsable onPress={() => library.seekBy(-15)} label="−15" haptica escala={0.88} style={{ width: 52, height: 56, alignItems: "center", justifyContent: "center" }}>
                <Icono nombre="atras" size={36} color={c.ink} />
              </Pulsable>
              <Pulsable onPress={library.toggle} label={cargando ? t.cargando : library.playing ? t.pausar : t.reproducir} haptica escala={0.92} style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                {cargando ? <ActivityIndicator color={c.accentInk} size="large" /> : <Icono nombre={library.playing ? "pause" : "play"} size={36} color={c.accentInk} />}
              </Pulsable>
              <Pulsable onPress={() => library.seekBy(15)} label="+15" haptica escala={0.88} style={{ width: 52, height: 56, alignItems: "center", justifyContent: "center" }}>
                <Icono nombre="adelante" size={36} color={c.ink} />
              </Pulsable>
              <Pulsable onPress={library.siguiente} disabled={!cola.haySiguiente} label={t.siguiente} haptica escala={0.88} style={{ width: 48, height: 56, alignItems: "center", justifyContent: "center", opacity: cola.haySiguiente ? 1 : 0.3 }}>
                <Icono nombre="siguiente" size={28} color={c.ink} />
              </Pulsable>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 10 }}>
              <Chip c={c} icono="velocidad" texto={`${library.settings.rate}×`} onPress={ciclarVelocidad} />
              <Chip c={c} icono="luna" texto={sueno} activo={library.sleepLabel != null} onPress={ciclarSueno} />
              {hayLectura ? <Chip c={c} icono="libro" texto={rotuloLectura} activo={leyendo} onPress={() => { mostrarComentario(); setVerLectura(!leyendo); }} /> : null}
              {hayTexto ? <Chip c={c} icono="texto" texto={t.texto} activo={conSubtitulo} onPress={() => { mostrarComentario(); library.updateSettings({ captions: !conSubtitulo }); }} /> : null}
            </View>
          </>
        )}
        </View>
        {verLectura || limpia ? null : (
        <Animated.View entering={FadeIn} exiting={FadeOut.duration(160)}>
        <ScrollView style={{ flexGrow: 0, maxHeight: 190 }} nestedScrollEnabled showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <LibrosDelEpisodio episodioId={episode.id} />
        </ScrollView>
        </Animated.View>
        )}
      </View>
    </View>
  );
}

/** Cuando la obra del mismo episodio cambia de tamaño, pasa del anterior al nuevo con un muelle. */
function CrecerSuave({ alto, clave, children }: { alto: number; clave: string; children: ReactNode }) {
  const reducir = useMovimientoReducido();
  const escala = useSharedValue(1);
  const antes = useRef({ alto, clave });
  useLayoutEffect(() => {
    const previo = antes.current;
    antes.current = { alto, clave };
    if (reducir || previo.clave !== clave || previo.alto === alto || !(previo.alto > 0) || !(alto > 0)) return;
    escala.set((previo.alto / alto) * escala.get());
    escala.set(withSpring(1, { damping: 24, stiffness: 190 }));
  }, [alto, clave, escala, reducir]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));
  return <Animated.View style={estilo}>{children}</Animated.View>;
}

/** Fondo desenfocado. Solo se rehace al cambiar la obra. */
const FondoObra = memo(function FondoObra({ src }: { src: string }) {
  return (
    <>
      {src ? <Image source={fuenteDeObra(src)} blurRadius={40} resizeMode="cover" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { opacity: 0.35 }]} /> : null}
      <LinearGradient colors={["rgba(12,11,9,0.2)", "rgba(12,11,9,0.7)", c.gallery]} locations={[0, 0.55, 0.85]} style={StyleSheet.absoluteFill} pointerEvents="none" />
    </>
  );
});

/** La barra lee el reloj por su cuenta. */
function ScrubberEnVivo({ maximo, onBuscar, etiqueta }: { maximo: number; onBuscar: (segundos: number) => void; etiqueta: string }) {
  const tiempo = useTiempo();
  return <Scrubber valor={tiempo} maximo={maximo} onBuscar={onBuscar} color={c.accent} pista="rgba(244,236,226,0.18)" texto={c.muted} etiqueta={etiqueta} tintaEtiqueta={c.accentInk} />;
}

/** Subtítulo del momento. Solo se repinta cuando cambia la frase. */
function SubtituloEnVivo() {
  const { library } = useTema();
  const { cues, captions } = library.catalog;
  const cuando = useDelTiempo((s) => frameAt(cues, captions, s, true).captionText ?? "");
  if (!cuando) return null;
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut.duration(160)} style={{ marginHorizontal: 20, padding: 14, borderRadius: 18, backgroundColor: "rgba(244,236,226,0.07)" }}>
      <Text numberOfLines={3} style={{ color: c.ink, fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 }}>{cuando}</Text>
    </Animated.View>
  );
}

/** El texto sincronizado sigue el reloj sin repintar el resto de la pantalla. */
function PanelEnVivo(props: Omit<Parameters<typeof PanelTextoApp>[0], "tiempo">) {
  const tiempo = useTiempo();
  return <PanelTextoApp {...props} tiempo={tiempo} />;
}

/**
 * Deslizar hacia abajo la cabecera cierra «Ahora». La pantalla es completa y no hoja (ver _layout.tsx),
 * así que este gesto sustituye al de la hoja sin competir con la barra ni con el scroll de «Libros».
 */
function useDeslizarParaCerrar(alCerrar: () => void) {
  const vivo = useRef(alCerrar);
  vivo.current = alCerrar;
  return useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => esDeslizarAbajo(g.dx, g.dy),
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_e, g) => {
        if (cierraAlSoltar(g.dy, g.vy)) vivo.current();
      },
    }),
  ).current;
}

/** Pide el texto a la API con el token de la sesión. Con la función apagada en el servidor, queda en "apagado". */
function useTextoEpisodio(id: string | null, idioma: "es" | "en"): { carga: CargaTexto; reintentar: () => void } {
  const [carga, setCarga] = useState<CargaTexto>({ tipo: "cargando" });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (!id) return;
    let vivo = true;
    setCarga({ tipo: "cargando" });
    void (async () => {
      const sesion = await supabaseApp()?.auth.getSession();
      const token = sesion?.data.session?.access_token ?? null;
      const base = baseDeContenido();
      const resultado = await cargarTexto({ base, id, idioma, token });
      if (vivo) setCarga(resultado);
    })().catch(() => {
      if (vivo) setCarga({ tipo: "error" });
    });
    return () => {
      vivo = false;
    };
  }, [id, idioma, intento]);
  return { carga, reintentar: () => setIntento((valor) => valor + 1) };
}
