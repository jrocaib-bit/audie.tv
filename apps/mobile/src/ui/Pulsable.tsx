import { useState } from "react";
import { Animated, Pressable, type AccessibilityActionEvent, type AccessibilityRole, type StyleProp, type ViewStyle } from "react-native";
import { repartirEstilo } from "./estilo";
import { haptico, useMovimientoReducido } from "./tema";

/** Acción extra para el lector de pantalla, como «Quitar» en las tarjetas de Hoy. */
export type AccionAccesible = { nombre: string; etiqueta: string; onAccion: () => void };

type Props = {
  onPress?: () => void;
  /** Pulsación larga. Quien la usa abre un menú y pone la háptica. */
  onLongPress?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Escala al pulsar. */
  escala?: number;
  haptica?: boolean;
  role?: AccessibilityRole;
  label?: string;
  selected?: boolean;
  disabled?: boolean;
  hitSlop?: number;
  acciones?: readonly AccionAccesible[];
};

/** Las propiedades de accesibilidad de una lista de acciones. Sin acciones, ninguna. */
export function accionesAccesibles(acciones: readonly { nombre: string; etiqueta?: string; onAccion: () => void }[]) {
  if (acciones.length === 0) return {};
  return {
    accessibilityActions: acciones.map((a) => ({ name: a.nombre, label: a.etiqueta })),
    onAccessibilityAction: (e: AccessibilityActionEvent) => acciones.find((a) => a.nombre === e.nativeEvent.actionName)?.onAccion(),
  };
}

/** Cualquier cosa pulsable: se encoge un poco al tocarla. */
export function Pulsable({ onPress, onLongPress, children, style, escala = 0.97, haptica = false, role = "button", label, selected, disabled, hitSlop, acciones = [] }: Props) {
  const [valor] = useState(() => new Animated.Value(1));
  const reducir = useMovimientoReducido();
  const mover = (a: number) => {
    if (reducir) return;
    Animated.spring(valor, { toValue: a, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  };
  const { fuera, dentro } = repartirEstilo<ViewStyle>(style);
  return (
    <Pressable
      style={fuera}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => mover(escala)}
      onPressOut={() => mover(1)}
      onLongPress={onLongPress}
      delayLongPress={onLongPress ? 450 : undefined}
      {...accionesAccesibles(onLongPress ? [{ nombre: "longpress", onAccion: onLongPress }, ...acciones] : acciones)}
      onPress={() => {
        if (haptica) haptico();
        onPress?.();
      }}
    >
      <Animated.View style={[dentro, { transform: [{ scale: valor }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
