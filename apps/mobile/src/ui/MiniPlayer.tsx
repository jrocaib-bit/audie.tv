import { useRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityIndicator, Animated, PanResponder, Text, View } from "react-native";
import { accionDeDeslizar, esDeslizarHorizontal, limitar } from "../reproductor";
import { useTiempo } from "../state";
import { fonts } from "../theme";
import { BARRA, SOMBRA_FLOTANTE } from "./barra-flotante";
import { Icono } from "./Icono";
import { ObraMarco } from "./ObraMarco";
import { ProgressBar } from "./ProgressBar";
import { Pulsable } from "./Pulsable";
import { haptico, useMovimientoReducido, type Paleta } from "./tema";

/** Lo que se desplaza la tarjeta al deslizar: sigue al dedo a medias y con tope, como pista discreta. */
const DESLIZ_MAX = 36;
/** Zona táctil del botón de cerrar y su separación del borde derecho de la tarjeta. */
const CERRAR = { lado: 44, margen: 4 } as const;

type Props = { c: Paleta; sobrePestanas?: boolean; src: string; titulo: string; subtitulo: string; duracion: number; jugando: boolean; etiquetaPlay: string; cargando?: boolean; error?: string; haySiguiente?: boolean; onSiguiente?: () => void; etiquetaSiguiente?: string; hayAnterior?: boolean; onAnterior?: () => void; onToggle: () => void; onAbrir: () => void; onCerrar: () => void; etiquetaCerrar: string };

export function MiniPlayer({ c, sobrePestanas = true, src, titulo, subtitulo, duracion, jugando, etiquetaPlay, cargando, error, haySiguiente, onSiguiente, etiquetaSiguiente, hayAnterior, onAnterior, onToggle, onAbrir, onCerrar, etiquetaCerrar }: Props) {
  const insets = useSafeAreaInsets();
  const reducir = useMovimientoReducido();
  const desliz = useRef(new Animated.Value(0)).current;
  const vivo = useRef({ haySiguiente, onSiguiente, hayAnterior, onAnterior, reducir });
  vivo.current = { haySiguiente, onSiguiente, hayAnterior, onAnterior, reducir };
  // Deslizar a la izquierda pasa al siguiente y a la derecha al anterior. Un toque sigue abriendo el reproductor.
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => esDeslizarHorizontal(g.dx, g.dy),
      onPanResponderTerminationRequest: () => true,
      onPanResponderMove: (_e, g) => {
        if (!vivo.current.reducir) desliz.setValue(limitar(g.dx * 0.4, -DESLIZ_MAX, DESLIZ_MAX));
      },
      onPanResponderRelease: (_e, g) => {
        const v = vivo.current;
        const accion = accionDeDeslizar(g.dx, g.vx);
        if (accion === "siguiente" && v.haySiguiente && v.onSiguiente) {
          haptico();
          v.onSiguiente();
        } else if (accion === "anterior" && v.hayAnterior && v.onAnterior) {
          haptico();
          v.onAnterior();
        }
        volver();
      },
      onPanResponderTerminate: () => volver(),
    }),
  ).current;
  function volver() {
    if (vivo.current.reducir) desliz.setValue(0);
    else Animated.spring(desliz, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4 }).start();
  }
  // Sobre las pestañas flota encima de la píldora, que ya lleva el margen inferior del sistema.
  const abajo = sobrePestanas ? BARRA.separacionMini : Math.max(insets.bottom, 8);
  return (
    <View pointerEvents="box-none" style={{ paddingHorizontal: sobrePestanas ? BARRA.margenLateral : 10, paddingBottom: abajo, backgroundColor: sobrePestanas ? "transparent" : c.bg }}>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: desliz }] }}>
      <Pulsable onPress={onAbrir} label={titulo} escala={0.985} style={{ height: sobrePestanas ? BARRA.altoMini : undefined, justifyContent: "space-between", borderRadius: 22, backgroundColor: "#1B1815", borderWidth: 1, borderColor: "#2E2924", overflow: "hidden", boxShadow: sobrePestanas ? SOMBRA_FLOTANTE : undefined }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, paddingRight: CERRAR.lado + CERRAR.margen }}>
          <ObraMarco src={src} style={{ width: 52, height: 52, borderRadius: 12 }} desenfoque={12} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.serif, fontSize: 17 }}>{titulo}</Text>
            <Text numberOfLines={1} style={{ color: c.muted, fontFamily: fonts.sans, fontSize: 13 }}>{error ?? subtitulo}</Text>
          </View>
          <Pulsable onPress={onToggle} label={etiquetaPlay} haptica escala={0.88} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#E0C48A", alignItems: "center", justifyContent: "center" }}>
            {cargando ? <ActivityIndicator color="#100E0C" /> : <Icono nombre={jugando ? "pause" : "play"} size={22} color="#100E0C" />}
          </Pulsable>
          {onSiguiente ? (
            <Pulsable onPress={onSiguiente} disabled={!haySiguiente} label={etiquetaSiguiente} haptica escala={0.88} hitSlop={6} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: haySiguiente ? 1 : 0.3 }}>
              <Icono nombre="siguiente" size={24} color={c.ink} />
            </Pulsable>
          ) : null}
        </View>
        <BarraMini duracion={duracion} />
      </Pulsable>
      {/* Hermano de la tarjeta y no hijo: pulsarlo no abre el reproductor y el lector de pantalla lo enfoca aparte. */}
      <Pulsable onPress={onCerrar} label={etiquetaCerrar} haptica escala={0.88} style={{ position: "absolute", top: 13, right: CERRAR.margen, width: CERRAR.lado, height: CERRAR.lado, alignItems: "center", justifyContent: "center" }}>
        <Icono nombre="cerrar" size={20} color={c.muted} />
      </Pulsable>
      </Animated.View>
    </View>
  );
}

/** Solo la barra fina sigue al reloj: el resto del mini reproductor no se repinta con cada tick. */
function BarraMini({ duracion }: { duracion: number }) {
  const tiempo = useTiempo();
  return <ProgressBar fraccion={Math.min(1, tiempo / Math.max(1, duracion))} color="#C9A96E" pista="#2E2924" alto={3} seguir={250} />;
}
