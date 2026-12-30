import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PanResponder, Text, View, useWindowDimensions, type GestureResponderHandlers } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { esDeslizarHorizontal } from "../reproductor";
import { fonts } from "../theme";
import { salidaAlSoltar, umbralQuitar } from "./deslizar-quitar";
import { Icono } from "./Icono";
import { haptico, hapticoMenu, useMovimientoReducido, type Paleta } from "./tema";

const MUELLE_VUELTA = { damping: 22, stiffness: 240, mass: 0.8 } as const;
const MUELLE_SALIDA = { damping: 30, stiffness: 210, mass: 0.8, overshootClamping: true } as const;
const ANCHO_AVISO = 72;

type Props = {
  c: Paleta;
  /** Lo que se lee detrás de la tarjeta: «Quitar». */
  etiqueta: string;
  onQuitar: () => void;
  /** Mientras el dedo arrastra, quien contiene la lista apaga su scroll vertical. */
  onArrastre: (activo: boolean) => void;
  /** Separación con lo siguiente en la lista. Se cierra junto con la tarjeta. */
  separacion?: number;
  /**
   * Con una función, el gesto solo se coge desde donde ella ponga `asa`. Es para bloques con su propio
   * scroll horizontal dentro, que si no competiría con este.
   */
  children: ReactNode | ((asa: GestureResponderHandlers) => ReactNode);
};

/**
 * Tarjeta que se quita deslizándola a la izquierda o a la derecha. Va con PanResponder, como el mini reproductor
 * y la cabecera de «Ahora»: al reconocer el arrastre se cancela el toque de lo que hay dentro.
 * No es accesible por sí misma: cada tarjeta lleva además su acción «Quitar» y su menú.
 */
export function Deslizable({ c, etiqueta, onQuitar, onArrastre, separacion = 0, children }: Props) {
  const ventana = useWindowDimensions().width;
  const reducir = useMovimientoReducido();
  const [alto, setAlto] = useState(0);
  const x = useSharedValue(0);
  /** 0 entera, 1 cerrada del todo. */
  const cierre = useSharedValue(0);
  const altoFijo = useSharedValue(0);
  const estado = useRef({ arrastrando: false, pasado: false, saliendo: false });
  const umbral = umbralQuitar(ventana);
  const vivo = useRef({ alto, onArrastre, onQuitar, reducir, umbral, ventana });
  useLayoutEffect(() => {
    vivo.current = { alto, onArrastre, onQuitar, reducir, umbral, ventana };
  });

  const arrastrar = (activo: boolean) => {
    if (estado.current.arrastrando === activo) return;
    estado.current.arrastrando = activo;
    vivo.current.onArrastre(activo);
  };
  // Si la tarjeta desaparece a mitad de arrastre, la lista recupera su scroll.
  useEffect(() => () => arrastrar(false), []);

  const quitar = () => vivo.current.onQuitar();
  const volver = () => {
    arrastrar(false);
    x.set(vivo.current.reducir ? 0 : withSpring(0, MUELLE_VUELTA));
  };
  const salir = (lado: -1 | 1, velocidad: number) => {
    const v = vivo.current;
    arrastrar(false);
    estado.current.saliendo = true;
    if (v.reducir) return quitar();
    altoFijo.set(v.alto);
    x.set(withSpring(lado * v.ventana, { ...MUELLE_SALIDA, velocity: velocidad * 1000 }));
    cierre.set(
      withTiming(1, { duration: 300 }, (fin) => {
        if (fin) runOnJS(quitar)();
      }),
    );
  };

  // Las refs se leen cuando llega el toque, no al pintar.
  const [pan] = useState(() =>
    // eslint-disable-next-line react-hooks/refs
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => !estado.current.saliendo && esDeslizarHorizontal(g.dx, g.dy),
      // Con el arrastre en marcha, el scroll de la lista no se lo queda.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        estado.current.pasado = false;
        arrastrar(true);
      },
      onPanResponderMove: (_e, g) => {
        x.set(g.dx);
        const pasado = Math.abs(g.dx) >= vivo.current.umbral;
        if (pasado === estado.current.pasado) return;
        estado.current.pasado = pasado;
        if (pasado) hapticoMenu();
        else haptico();
      },
      onPanResponderRelease: (_e, g) => {
        const lado = salidaAlSoltar(g.dx, g.vx, vivo.current.umbral);
        if (lado === 0) volver();
        else salir(lado, g.vx);
      },
      onPanResponderTerminate: volver,
    }),
  );

  const caja = useAnimatedStyle(() => {
    if (cierre.value === 0) return {};
    return { height: altoFijo.value * (1 - cierre.value), marginBottom: -separacion * cierre.value };
  }, [separacion]);
  const tarjeta = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // «Quitar» asoma al acercarse al umbral y queda entero al pasarlo.
  const avisoDerecha = useAnimatedStyle(() => ({
    opacity: interpolate(-x.value, [umbral * 0.6, umbral], [0, 1], Extrapolation.CLAMP) * (1 - cierre.value),
    transform: [{ scale: interpolate(-x.value, [umbral * 0.6, umbral], [0.8, 1], Extrapolation.CLAMP) }],
  }), [umbral]);
  const avisoIzquierda = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [umbral * 0.6, umbral], [0, 1], Extrapolation.CLAMP) * (1 - cierre.value),
    transform: [{ scale: interpolate(x.value, [umbral * 0.6, umbral], [0.8, 1], Extrapolation.CLAMP) }],
  }), [umbral]);

  const aviso = (
    <>
      <Icono nombre="cerrar" size={22} color={c.accent} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: c.accent, fontFamily: fonts.medium, fontSize: 14, fontWeight: "600" }}>{etiqueta}</Text>
    </>
  );
  const lugar = { position: "absolute", top: 0, bottom: 0, width: ANCHO_AVISO, alignItems: "center", justifyContent: "center", gap: 4 } as const;
  const conAsa = typeof children === "function";

  return (
    <Animated.View style={caja}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
        <Animated.View style={[lugar, { left: 0 }, avisoIzquierda]}>{aviso}</Animated.View>
        <Animated.View style={[lugar, { right: 0 }, avisoDerecha]}>{aviso}</Animated.View>
      </View>
      <Animated.View {...(conAsa ? null : pan.panHandlers)} onLayout={(e) => setAlto(e.nativeEvent.layout.height)} style={tarjeta}>
        {conAsa ? children(pan.panHandlers) : children}
      </Animated.View>
    </Animated.View>
  );
}
