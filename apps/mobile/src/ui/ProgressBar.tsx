import { useEffect, useRef, useState } from "react";
import { Animated, Easing, View, type StyleProp, type ViewStyle } from "react-native";
import { duracionTransicion } from "../reproductor";
import { useMovimientoReducido } from "./tema";

/**
 * Barra de progreso. Se rellena con transform (driver nativo).
 * Con `seguir` (intervalo de actualización en ms) sigue la reproducción: los avances pequeños se animan
 * en línea recta durante ese intervalo y los saltos se aplican al momento. Sin él, cada cambio dura 700 ms.
 */
export function ProgressBar({ fraccion, color, pista, alto = 6, style, seguir }: { fraccion: number; color: string; pista: string; alto?: number; style?: StyleProp<ViewStyle>; seguir?: number }) {
  const reducir = useMovimientoReducido();
  const [ancho, setAncho] = useState(0);
  const valor = useRef(new Animated.Value(0)).current;
  const f = Math.min(1, Math.max(0, fraccion));
  const anterior = useRef(f);
  useEffect(() => {
    const desde = anterior.current;
    anterior.current = f;
    const duracion = seguir != null ? duracionTransicion(desde, f, seguir) : 700;
    if (reducir || duracion === 0) {
      valor.setValue(f);
      return;
    }
    const animacion = Animated.timing(valor, { toValue: f, duration: duracion, easing: seguir != null ? Easing.linear : undefined, useNativeDriver: true });
    animacion.start();
    return () => animacion.stop();
  }, [f, reducir, seguir, valor]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100) }}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      style={[{ height: alto, borderRadius: alto, backgroundColor: pista, overflow: "hidden" }, style]}
    >
      <Animated.View
        style={{
          height: alto,
          width: ancho,
          borderRadius: alto,
          backgroundColor: color,
          transform: [{ translateX: valor.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] }) }],
        }}
      />
    </View>
  );
}
