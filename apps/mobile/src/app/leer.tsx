import { FUENTE_TORRES_AMAT, PALETA_TEXTO, capituloPedido, capitulosVecinos, destinosDeCapitulo, librosDelIndice, nombreDeCapitulo, referenciaCapitulo, textosLectura, textosPanel, type CapituloVecino } from "@audite/domain";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { indiceBiblia } from "../biblia";
import { Aviso, AvisoCopia, AvisoCuenta, BotonLectura, COLUMNA, CabeceraLectura, ControlesTexto, Escuchar, Versiculos, type Idioma, type PaletaTexto } from "../lecturas/piezas";
import { useCapitulo, usePreferenciasTexto } from "../lecturas/useLecturas";
import { fonts } from "../theme";
import { Icono } from "../ui/Icono";
import { useTema } from "../ui/tema";

/** Lector de capítulos: `/leer?libro=gn&capitulo=1`. */
export default function Leer() {
  const { lang } = useTema();
  const router = useRouter();
  const tx = textosLectura(lang);
  const parametros = useLocalSearchParams<{ libro?: string; capitulo?: string }>();
  const { libro, capitulo } = capituloPedido(indiceBiblia, parametros.libro, parametros.capitulo);
  const { anterior, siguiente } = capitulosVecinos(indiceBiblia, libro.id, capitulo, lang);
  const { tamano, modo, cambiarTamano, alternarModo } = usePreferenciasTexto();
  const p = PALETA_TEXTO[modo];
  const { resultado, reintentar } = useCapitulo(libro.id, capitulo, lang);
  const estado = resultado?.estado;
  const [selector, setSelector] = useState(false);
  const pagina = useRef<ScrollViewInstance>(null);
  const ficha = libro.capitulos.find((item) => item.n === capitulo);
  const nombre = referenciaCapitulo({ id: libro.id, nombre: libro.titulo[lang] }, capitulo, lang);

  const ir = (libroId: string, n: number) => {
    setSelector(false);
    router.setParams({ libro: libroId, capitulo: String(n) });
  };
  // Cada capítulo empieza por arriba.
  useEffect(() => {
    pagina.current?.scrollTo({ y: 0, animated: false });
  }, [libro.id, capitulo]);

  const paso = (vecino: CapituloVecino | null, etiqueta: string, texto: (nombre: string) => string) =>
    vecino ? <BotonLectura p={p} texto={texto(vecino.nombre)} label={`${etiqueta}: ${vecino.nombre}`} onPress={() => ir(vecino.libro, vecino.capitulo)} style={{ flexShrink: 1, minHeight: 48, borderRadius: 24 }} /> : <View />;

  return (
    <ScrollView ref={pagina} style={{ backgroundColor: p.fondo }} contentContainerStyle={[COLUMNA, { paddingTop: 8, paddingBottom: 72 }]}>
      <CabeceraLectura p={p} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <BotonLectura p={p} label={`${tx.elegirCapitulo}. ${nombre}`} texto={tx.elegirCapitulo} icono="libro" onPress={() => setSelector(true)} />
        <ControlesTexto p={p} lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
      </View>
      <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 42, lineHeight: 48, marginTop: 28 }}>{nombre}</Text>
      {ficha?.unido ? <Text style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 16, lineHeight: 23, marginTop: 8 }}>{ficha.unido.nota[lang]}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <Escuchar p={p} lang={lang} episodios={ficha ? destinosDeCapitulo(ficha).map((destino) => destino.id) : []} nombre={nombreDeCapitulo(libro, capitulo, lang)} />
      </View>
      <AvisoCopia p={p} lang={lang} aviso={estado?.tipo === "listo" ? resultado!.aviso : null} />

      <View style={{ marginTop: 26, minHeight: 200 }}>
        {!estado ? <Text accessibilityLiveRegion="polite" style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 17 }}>{tx.cargandoCapitulo}</Text> : null}
        {estado?.tipo === "error" ? <Aviso p={p} texto={resultado?.aviso === "sin-red" ? tx.errorSinRed : tx.errorCapitulo} accion={tx.reintentar} onAccion={reintentar} /> : null}
        {estado?.tipo === "apagado" ? <Aviso p={p} texto={tx.noDisponible} /> : null}
        {estado?.tipo === "sin-texto" ? <Aviso p={p} texto={estado.motivo ?? tx.sinTexto} /> : null}
        {estado?.tipo === "sin-sesion" || estado?.tipo === "sin-permiso" ? <AvisoCuenta p={p} lang={lang} motivo={estado.tipo} onReintentar={reintentar} /> : null}
        {estado?.tipo === "listo" ? (
          <>
            <Versiculos p={p} lang={lang} versiculos={estado.capitulo.versiculos} audio={estado.capitulo.audio} tamano={tamano} />
            <Text testID="aviso-fuente" style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, marginTop: 32 }}>
              {estado.capitulo.muestra ? textosPanel(lang).muestra : estado.capitulo.fuente === FUENTE_TORRES_AMAT ? textosPanel(lang).avisoTorresAmat : estado.capitulo.credito}
            </Text>
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 28, paddingTop: 20, borderTopWidth: 1, borderColor: p.borde }}>
        {paso(anterior, tx.capituloAnterior, (texto) => `← ${texto}`)}
        {paso(siguiente, tx.capituloSiguiente, (texto) => `${texto} →`)}
      </View>
      <Selector p={p} lang={lang} visible={selector} libroId={libro.id} capitulo={capitulo} onElegir={ir} onCerrar={() => setSelector(false)} />
    </ScrollView>
  );
}

const LIBROS = librosDelIndice(indiceBiblia);

/** Hoja para elegir libro y capítulo sin salir del lector. */
function Selector({ p, lang, visible, libroId, capitulo, onElegir, onCerrar }: { p: PaletaTexto; lang: Idioma; visible: boolean; libroId: string; capitulo: number; onElegir: (libro: string, capitulo: number) => void; onCerrar: () => void }) {
  const tx = textosLectura(lang);
  const insets = useSafeAreaInsets();
  const [abierto, setAbierto] = useState(libroId);
  const lista = useRef<ScrollViewInstance>(null);
  const colocado = useRef(false);
  /** Al abrir, el libro que se lee queda a la vista. Después no se mueve la lista. */
  const irAlLibro = (y: number) => {
    if (colocado.current) return;
    colocado.current = true;
    lista.current?.scrollTo({ y: Math.max(0, y - 52), animated: false });
  };
  return (
    <Modal visible={visible} animationType="none" onRequestClose={onCerrar} onShow={() => { colocado.current = false; setAbierto(libroId); }}>
      <View style={{ flex: 1, backgroundColor: p.fondo, paddingTop: insets.top + 8 }}>
        <View style={[COLUMNA, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 10 }]}>
          <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 26 }}>{tx.elegirCapitulo}</Text>
          <BotonLectura p={p} icono="cerrar" label={tx.cerrarSelector} onPress={onCerrar} />
        </View>
        <ScrollView ref={lista} contentContainerStyle={[COLUMNA, { paddingBottom: insets.bottom + 40 }]}>
          {LIBROS.map((item) => (
            <View key={item.id} onLayout={item.id === libroId ? (evento) => irAlLibro(evento.nativeEvent.layout.y) : undefined}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: item.id === abierto }} onPress={() => setAbierto(item.id === abierto ? "" : item.id)} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: item.id === libroId ? p.numero : p.tinta, fontFamily: fonts.serif, fontSize: 20, flexShrink: 1 }}>{item.titulo[lang]}</Text>
                <Icono nombre={item.id === abierto ? "arriba" : "abajo"} size={18} color={p.suave} />
              </Pressable>
              {item.id === abierto ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 14 }}>
                  {item.capitulos.map(({ n }) => <BotonLectura key={n} p={p} texto={String(n)} label={nombreDeCapitulo(item, n, lang)} activo={item.id === libroId && n === capitulo} onPress={() => onElegir(item.id, n)} style={{ paddingHorizontal: 4, minWidth: 48 }} />)}
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}
