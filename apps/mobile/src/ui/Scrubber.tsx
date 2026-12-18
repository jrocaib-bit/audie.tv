import { useEffect, useRef, useState } from "react";
import { PanResponder, Text, View, type HostInstance } from "react-native";
import { formatClock } from "@audite/domain";
import { ESPERA_BUSQUEDA_MS, SALTO_SEGUNDOS, actualizarBusqueda, limitar, nuevaBusqueda, posicionMostrada, xASegundos, xInicial, type Busqueda } from "../reproductor";
import { fonts } from "../theme";

/** Etiqueta con el tiempo encima del pulgar mientras se arrastra. Ponla a false para quitarla. */
export const ETIQUETA_ARRASTRE = true;
const ANCHO_ETIQUETA = 58;

type Props = { valor: number; maximo: number; onBuscar: (segundos: number) => void; color: string; pista: string; texto: string; etiqueta: string; tintaEtiqueta?: string };

/**
 * Barra de posición arrastrable, con tiempo transcurrido y restante.
 * La posición sale del punto donde empezó el toque más el desplazamiento del gesto (coordenadas de página),
 * así el pulgar sigue al dedo en iOS y Android aunque salga de la barra.
 *
 * En iOS ningún ajuste del PanResponder (captura, `onPanResponderTerminationRequest`, `onShouldBlockNativeResponder`)
 * impide que un reconocedor nativo de fuera de la vista React cancele el toque: RCTSurfaceTouchHandler cede ante él
 * y manda `touchcancel`. Por eso «Ahora» es pantalla completa y no hoja (ver app/_layout.tsx).
 */
export function Scrubber({ valor, maximo, onBuscar, color, pista, texto, etiqueta, tintaEtiqueta = "#100E0C" }: Props) {
  const barra = useRef<HostInstance>(null);
  const ancho = useRef(1);
  const origen = useRef<number | null>(null);
  const inicio = useRef(0);
  const movido = useRef(false);
  const ultimo = useRef<number | null>(null);
  const busqueda = useRef<Busqueda | null>(null);
  const caduca = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [arrastre, setArrastre] = useState<number | null>(null);
  const [, refrescar] = useState(0);
  const ref = useRef({ maximo, onBuscar });
  ref.current = { maximo, onBuscar };

  useEffect(() => () => {
    if (caduca.current) clearTimeout(caduca.current);
  }, []);

  const medir = () => {
    barra.current?.measureInWindow((x, _y, w) => {
      if (Number.isFinite(x)) origen.current = x;
      if (w > 0) ancho.current = w;
    });
  };
  const aSegundos = (x: number) => xASegundos(x, ancho.current, ref.current.maximo);
  /** Busca y mantiene el pulgar en el destino hasta que el reproductor lo confirme o pasen ~2 s. */
  const buscar = (s: number) => {
    busqueda.current = nuevaBusqueda(s, Date.now());
    ref.current.onBuscar(s);
    setArrastre(null);
    if (caduca.current) clearTimeout(caduca.current);
    caduca.current = setTimeout(() => refrescar((n) => n + 1), ESPERA_BUSQUEDA_MS + 50);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        medir();
        movido.current = false;
        const { locationX, pageX } = e.nativeEvent;
        inicio.current = xInicial({ locationX, pageX, origen: origen.current, ancho: ancho.current });
        const s = aSegundos(inicio.current);
        ultimo.current = s;
        setArrastre(s);
      },
      onPanResponderMove: (_e, g) => {
        if (Math.abs(g.dx) > 2) movido.current = true;
        const s = aSegundos(inicio.current + g.dx);
        ultimo.current = s;
        setArrastre(s);
      },
      // Un toque sin arrastrar también salta a ese punto.
      onPanResponderRelease: (_e, g) => buscar(aSegundos(inicio.current + g.dx)),
      // Si el sistema se lleva el gesto tras moverse, vale la última posición. Sin moverse no cambia nada.
      onPanResponderTerminate: () => {
        if (movido.current && ultimo.current != null) buscar(ultimo.current);
        else setArrastre(null);
      },
    }),
  ).current;

  busqueda.current = actualizarBusqueda(busqueda.current, valor, Date.now());
  const actual = arrastre ?? posicionMostrada(valor, busqueda.current);
  const f = maximo > 0 ? limitar(actual / maximo, 0, 1) : 0;
  const izquierdaEtiqueta = limitar(f * ancho.current - ANCHO_ETIQUETA / 2, 0, Math.max(0, ancho.current - ANCHO_ETIQUETA));
  return (
    <View style={{ overflow: "visible" }}>
      <View
        ref={barra}
        // Vista real en Fabric: es la que se mide con measureInWindow y la que recibe el gesto.
        collapsable={false}
        {...pan.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={etiqueta}
        accessibilityValue={{ min: 0, max: Math.round(maximo), now: Math.round(actual) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => buscar(limitar(actual + (e.nativeEvent.actionName === "increment" ? SALTO_SEGUNDOS : -SALTO_SEGUNDOS), 0, ref.current.maximo))}
        onLayout={(e) => {
          ancho.current = Math.max(1, e.nativeEvent.layout.width);
          medir();
        }}
        style={{ height: 44, justifyContent: "center", overflow: "visible" }}
      >
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: pista }}>
          <View style={{ width: `${f * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left: `${f * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: color, transform: [{ scale: arrastre != null ? 1.25 : 1 }] }} />
        {ETIQUETA_ARRASTRE && arrastre != null ? (
          <View pointerEvents="none" style={{ position: "absolute", zIndex: 2, elevation: 4, bottom: 38, left: izquierdaEtiqueta, width: ANCHO_ETIQUETA, paddingVertical: 3, borderRadius: 8, backgroundColor: color, alignItems: "center" }}>
            <Text style={{ color: tintaEtiqueta, fontFamily: fonts.medium, fontSize: 12, fontVariant: ["tabular-nums"] }}>{formatClock(actual)}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: texto, fontFamily: fonts.sans, fontSize: 13, fontVariant: ["tabular-nums"] }}>{formatClock(actual)}</Text>
        <Text style={{ color: texto, fontFamily: fonts.sans, fontSize: 13, fontVariant: ["tabular-nums"] }}>−{formatClock(Math.max(0, maximo - actual))}</Text>
      </View>
    </View>
  );
}
