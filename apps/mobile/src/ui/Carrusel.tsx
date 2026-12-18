import { memo, useEffect, useRef, type ReactNode } from "react";
import { Platform, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { ESPERA_CAMBIO_MS, ESTADO_INICIAL, asentar, confirmar, empezarGesto, type EstadoCarrusel } from "./carrusel-logica";
import { useMovimientoReducido } from "./tema";

type Props = {
  n: number;
  /** Elemento activo (controlado). */
  indice: number;
  onCambia: (i: number) => void;
  ancho: number;
  alto: number;
  /** Ancho visible: el activo se centra y los vecinos asoman a los lados. */
  vista: number;
  separacion?: number;
  /** Cambia cuando el contenido se rehace y hay que recolocar sin animar. */
  clave?: string;
  render: (i: number, activo: boolean) => ReactNode;
};

const WEB = Platform.OS === "web";

/**
 * Paginado horizontal con vecinos asomando. Rebota en los extremos, no da la vuelta.
 * Cada arrastre del usuario pide como mucho un cambio. El final del impulso y el temporizador de respaldo
 * no lo piden dos veces, y los desplazamientos programados nunca piden nada.
 */
function CarruselBase({ n, indice, onCambia, ancho, alto, vista, separacion = 12, clave, render }: Props) {
  const ref = useRef<ScrollViewInstance>(null);
  const reducir = useMovimientoReducido();
  const paso = ancho + separacion;
  const vivo = useRef({ n, indice, paso, onCambia, reducir });
  vivo.current = { n, indice, paso, onCambia, reducir };
  const estado = useRef<EstadoCarrusel>(ESTADO_INICIAL);
  const arrastrando = useRef(false);
  const enImpulso = useRef(false);
  /** Hasta cuándo un desplazamiento es nuestro (recolocar) y no del dedo. Solo hace falta en web, sin eventos de arrastre. */
  const programadoHasta = useRef(0);
  const respaldo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const caduca = useRef<ReturnType<typeof setTimeout> | null>(null);
  const primera = useRef(true);
  const claveAnterior = useRef(clave);

  const limpiar = () => {
    if (respaldo.current) clearTimeout(respaldo.current);
    if (caduca.current) clearTimeout(caduca.current);
    respaldo.current = null;
    caduca.current = null;
  };

  const irA = (i: number, animado: boolean) => {
    programadoHasta.current = Date.now() + 500;
    ref.current?.scrollTo({ x: i * vivo.current.paso, animated: animado });
  };

  useEffect(() => {
    // Llegó el nuevo índice o el contenido se rehízo: el cambio pedido queda resuelto.
    const rehecho = claveAnterior.current !== clave;
    limpiar();
    estado.current = confirmar(estado.current);
    irA(indice, !primera.current && !rehecho && !reducir);
    claveAnterior.current = clave;
    primera.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, clave, paso]);
  useEffect(() => limpiar, []);

  const alAsentar = (x: number) => {
    if (respaldo.current) clearTimeout(respaldo.current);
    respaldo.current = null;
    const v = vivo.current;
    const r = asentar(estado.current, { x, paso: v.paso, n: v.n, indice: v.indice, ahora: Date.now() });
    estado.current = r.estado;
    if (r.asiento.tipo === "cambiar") {
      v.onCambia(r.asiento.i);
      // Si quien manda no se mueve (p. ej. no hay vecino), el carrusel vuelve a su sitio.
      if (caduca.current) clearTimeout(caduca.current);
      caduca.current = setTimeout(() => {
        caduca.current = null;
        if (!estado.current.pedido) return;
        estado.current = confirmar(estado.current);
        irA(vivo.current.indice, !vivo.current.reducir);
      }, ESPERA_CAMBIO_MS);
    } else if (r.asiento.tipo === "recolocar") {
      irA(r.asiento.i, !v.reducir);
    }
  };

  // Respaldo por si no llega el final del impulso (se suelta sin velocidad). Nunca a mitad de arrastre o de impulso.
  const alMover = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (WEB && !arrastrando.current && Date.now() > programadoHasta.current) estado.current = empezarGesto(estado.current);
    if (respaldo.current) clearTimeout(respaldo.current);
    respaldo.current = setTimeout(() => {
      respaldo.current = null;
      if (arrastrando.current || enImpulso.current) return;
      alAsentar(x);
    }, 140);
  };

  const lado = Math.max(0, (vista - ancho) / 2);

  return (
    <View style={{ height: alto, width: vista }}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={paso}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        bounces
        scrollEventThrottle={32}
        onScroll={alMover}
        onScrollBeginDrag={() => {
          arrastrando.current = true;
          estado.current = empezarGesto(estado.current);
        }}
        onScrollEndDrag={() => {
          arrastrando.current = false;
        }}
        onMomentumScrollBegin={() => {
          enImpulso.current = true;
        }}
        onMomentumScrollEnd={(e) => {
          enImpulso.current = false;
          alAsentar(e.nativeEvent.contentOffset.x);
        }}
        contentContainerStyle={{ paddingHorizontal: lado, gap: separacion }}
      >
        {Array.from({ length: n }, (_, i) => {
          const activo = i === indice;
          return (
            <View key={i} accessibilityElementsHidden={!activo} importantForAccessibility={activo ? "auto" : "no-hide-descendants"} style={{ width: ancho, height: alto, opacity: activo ? 1 : 0.5 }}>
              {render(i, activo)}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const Carrusel = memo(CarruselBase);
