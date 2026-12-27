import {
  PALETA_TEXTO,
  acotarFecha,
  bloqueoDeMisa,
  dentroDeRango,
  diaCorto,
  elegirOpcion,
  fechaLarga,
  fechaPedida,
  fechaSinDia,
  lugarInicial,
  motivoDeMisaVacia,
  nombreDeColor,
  nombreDeLectura,
  nombreDeOpcion,
  nombreDeRango,
  rotulosDelIndice,
  sumarDias,
  textosLectura,
  textosPanel,
  tiraDeDias,
  type Eleccion,
  type LecturaServida,
  type LecturasDelDia,
} from "@audite/domain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { Calendario, CeldaDia, abrirLinea } from "../lecturas/calendario";
import { Aviso, AvisoCopia, AvisoCuenta, AvisoFuente, BotonLectura, COLUMNA, CabeceraLectura, ControlesTexto, Escuchar, FlechaAtras, PuntoColor, Rotulo, Versiculos, useVolver, type Idioma, type PaletaTexto } from "../lecturas/piezas";
import { guardarVuelta } from "../lecturas/vuelta";
import { useDia, useHoyMadrid, usePreferenciasTexto, useRangoLecturas } from "../lecturas/useLecturas";
import { fonts } from "../theme";
import { Icono } from "../ui/Icono";
import { useMovimientoReducido, useTema } from "../ui/tema";

const ALTO_INDICE = 60;

/** `misa`, `lectura` y `opcion` guardan el sitio al que se vuelve después de entrar en la cuenta. */
type Lugar = { misa?: string; lectura?: string; opcion?: string };

/** Lecturas de la misa de un día: `/lecturas?fecha=AAAA-MM-DD`. */
export default function LecturasDelDiaPantalla() {
  const { lang, library } = useTema();
  const router = useRouter();
  const volver = useVolver("/");
  const tx = textosLectura(lang);
  const hoy = useHoyMadrid();
  const parametros = useLocalSearchParams<{ fecha?: string } & Lugar>();
  const fecha = fechaPedida(parametros.fecha, hoy);
  const { tamano, modo, cambiarTamano, alternarModo } = usePreferenciasTexto();
  const p = PALETA_TEXTO[modo];
  const rango = useRangoLecturas();
  const { resultado, reintentar } = useDia(fecha, lang);
  const [calendario, setCalendario] = useState(false);
  const tira = tiraDeDias(fecha, rango);
  const estado = resultado?.estado;

  const irADia = (dia: string) => {
    setCalendario(false);
    router.setParams({ fecha: dia, misa: undefined, lectura: undefined, opcion: undefined });
  };
  /** Abre la hoja de cuenta y apunta dónde se estaba: aquí, para la vuelta normal, y en el dispositivo, para el enlace del correo. */
  const registrarse = (misa: string, lectura: number | null, opcion: number) => {
    const lugar = { fecha, misa, ...(lectura === null ? {} : { lectura: lectura + 1 }), ...(lectura !== null && opcion > 0 ? { opcion: opcion + 1 } : {}) };
    router.setParams({ fecha, misa, lectura: lugar.lectura ? String(lugar.lectura) : undefined, opcion: lugar.opcion ? String(lugar.opcion) : undefined });
    // Un episodio que se quiso escuchar antes ya no manda: al entrar se vuelve a la lectura.
    library.setPendiente(null);
    void guardarVuelta(AsyncStorage, lugar).then(() => router.push("/cuenta?para=lecturas"));
  };
  const irASemana = (delta: number) => irADia(rango ? acotarFecha(sumarDias(fecha, delta), rango) : sumarDias(fecha, delta));
  const fuera = (dia: string) => (rango ? !dentroDeRango(dia, rango) : false);

  const cabecera = (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginHorizontal: -10 }}>
        <View style={{ flexDirection: "row" }}>
          <BotonLectura p={p} sinBorde label={tx.semanaAnterior} disabled={fuera(sumarDias(tira[0]!, -1))} onPress={() => irASemana(-7)}><FlechaAtras color={p.tinta} /></BotonLectura>
          <BotonLectura p={p} sinBorde icono="chevron" label={tx.semanaSiguiente} disabled={fuera(sumarDias(tira[6]!, 1))} onPress={() => irASemana(7)} />
          <BotonLectura p={p} sinBorde icono="calendario" label={calendario ? tx.cerrarCalendario : tx.calendario} expandido={calendario} onPress={() => setCalendario((abierto) => !abierto)} style={calendario ? { backgroundColor: p.actual } : null} />
          {fecha !== hoy && !fuera(hoy) ? <BotonLectura p={p} sinBorde texto={tx.hoy} label={tx.volverHoy} onPress={() => irADia(hoy)} style={{ paddingHorizontal: 8 }} /> : null}
        </View>
        <ControlesTexto p={p} lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
      </View>
      <View accessibilityLabel={tx.dias} style={{ flexDirection: "row", gap: 2, marginTop: 4 }}>
        {tira.map((dia) => <CeldaDia key={dia} p={p} lang={lang} dia={dia} hoy={hoy} fecha={fecha} rango={rango} corto={diaCorto(dia, lang)} alto={54} onElegir={irADia} />)}
      </View>
      {calendario ? <Calendario key={fecha} p={p} lang={lang} fecha={fecha} hoy={hoy} rango={rango} onElegir={irADia} /> : null}
      <Text style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, marginTop: 12 }}>{abrirLinea(fechaLarga(fecha, lang))}</Text>
    </View>
  );

  if (estado?.tipo === "listo") {
    return (
      <>
        <CabeceraLectura p={p} volver={volver} />
        <Dia key={estado.dia.fecha} p={p} lang={lang} dia={estado.dia} tamano={tamano} cabecera={cabecera} aviso={<AvisoCopia p={p} lang={lang} aviso={resultado!.aviso} />} onReintentar={reintentar} lugar={parametros} onRegistro={registrarse} />
      </>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: p.fondo }} contentContainerStyle={[COLUMNA, { paddingBottom: 60 }]}>
      <CabeceraLectura p={p} volver={volver} />
      {cabecera}
      {!estado ? <Text accessibilityLiveRegion="polite" style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 17, paddingVertical: 32 }}>{tx.cargando}</Text> : null}
      {estado?.tipo === "error" ? <Aviso p={p} texto={resultado?.aviso === "sin-red" ? tx.errorSinRed : tx.error} accion={tx.reintentar} onAccion={reintentar} /> : null}
      {estado?.tipo === "apagado" ? <Aviso p={p} texto={tx.noDisponible} /> : null}
      {estado?.tipo === "fuera-de-rango" ? (
        <Aviso
          p={p}
          texto={tx.fueraDeRango(fechaSinDia(estado.rango.desde, lang), fechaSinDia(estado.rango.hasta, lang))}
          accion={tx.irA(fechaSinDia(acotarFecha(fecha, estado.rango), lang))}
          onAccion={() => irADia(acotarFecha(fecha, estado.rango))}
        />
      ) : null}
    </ScrollView>
  );
}

function Dia({ p, lang, dia, tamano, cabecera, aviso, onReintentar, lugar, onRegistro }: { p: PaletaTexto; lang: Idioma; dia: LecturasDelDia; tamano: number; cabecera: React.ReactNode; aviso: React.ReactNode; onReintentar: () => void; lugar: Lugar; onRegistro: (misa: string, lectura: number | null, opcion: number) => void }) {
  const tx = textosLectura(lang);
  const reducir = useMovimientoReducido();
  const [inicio] = useState(() => lugarInicial(dia.misas, lugar));
  const [misaId, setMisaId] = useState(inicio.misaId);
  const [eleccion, setEleccion] = useState<Eleccion>(inicio.eleccion);
  const [visible, setVisible] = useState(0);
  const lista = useRef<ScrollViewInstance>(null);
  const indice = useRef<ScrollViewInstance>(null);
  const cuerpoY = useRef(0);
  const posiciones = useRef(new Map<number, number>());
  const pastillas = useRef(new Map<number, { x: number; ancho: number }>());
  const fila = useFila(indice, !reducir);
  const misa = dia.misas.find((item) => item.id === misaId) ?? dia.misas[0];
  const vacia = misa ? motivoDeMisaVacia(misa) : null;
  const lecturas = vacia ? [] : (misa?.lecturas ?? []);
  const rotulos = rotulosDelIndice(lecturas, lang);
  const bloqueo = misa ? bloqueoDeMisa(misa) : null;
  const hayTexto = lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.versiculos));
  const rango = nombreDeRango(dia.celebracion.rango, lang);
  const color = misa?.color ?? dia.color;
  const suave = { color: p.suave, fontFamily: fonts.sans, fontSize: 15, lineHeight: 21 } as const;

  const irA = (i: number) => {
    setVisible(i);
    lista.current?.scrollTo({ y: Math.max(0, cuerpoY.current + (posiciones.current.get(i) ?? 0) - ALTO_INDICE), animated: !reducir });
  };
  /** Lectura a la que hay que bajar al abrir. Se espera a que esté medida, y solo se baja una vez. */
  const porLlegar = useRef(inicio.lectura);
  const llegar = () => {
    const i = porLlegar.current;
    if (i === null || cuerpoY.current === 0 || !posiciones.current.has(i)) return;
    porLlegar.current = null;
    requestAnimationFrame(() => irA(i));
  };
  const entrarY = (i: number | null) => onRegistro(misa?.id ?? "", i, i === null ? 0 : (eleccion[lecturas[i]?.id ?? ""] ?? 0));
  useEffect(() => {
    // Al centro, para que la flecha de ningún lado tape la pestaña activa.
    const pastilla = pastillas.current.get(visible);
    if (pastilla) indice.current?.scrollTo({ x: Math.max(0, pastilla.x + pastilla.ancho / 2 - fila.ancho / 2), animated: !reducir });
  }, [visible, reducir, fila.ancho]);

  return (
    <ScrollView
      ref={lista}
      style={{ flex: 1, backgroundColor: p.fondo }}
      contentContainerStyle={{ paddingBottom: 80 }}
      stickyHeaderIndices={lecturas.length > 0 ? [1] : undefined}
      scrollEventThrottle={100}
      onScroll={(evento) => {
        const y = evento.nativeEvent.contentOffset.y - cuerpoY.current + ALTO_INDICE + 80;
        let i = 0;
        for (const [pos, inicio] of posiciones.current) if (pos < lecturas.length && inicio <= y) i = Math.max(i, pos);
        setVisible(i);
      }}
    >
      {/* El aire de encima del índice va aquí. Como margen suyo, dejaría ver el texto por encima al quedarse fijo. */}
      <View style={[COLUMNA, { paddingBottom: 6 }]}>
        {cabecera}
        <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 25, lineHeight: 30 }}>{dia.celebracion.nombre}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 4 }}>
          {rango ? <Text style={suave}>{rango}</Text> : null}
          <PuntoColor color={color} borde={p.suave} />
          <Text style={suave}>{nombreDeColor(color, lang)}</Text>
        </View>
        {dia.otrasCelebraciones.length > 0 ? <Text style={[suave, { marginTop: 4 }]}>{tx.tambien}: {dia.otrasCelebraciones.map((otra) => otra.nombre).join(". ")}</Text> : null}
        {dia.notas.map((nota) => <Text key={nota} style={[suave, { marginTop: 4 }]}>{nota}</Text>)}
        {aviso}
        {dia.misas.length > 1 ? (
          <View accessibilityLabel={tx.misas} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, marginTop: 4 }}>
            {dia.misas.map((item) => <Opcion key={item.id} p={p} texto={item.nombre} elegida={item.id === misa?.id} onPress={() => { posiciones.current.clear(); setMisaId(item.id); setEleccion({}); setVisible(0); }} />)}
          </View>
        ) : null}
        {bloqueo ? <AvisoCuenta p={p} lang={lang} motivo={bloqueo} onReintentar={onReintentar} registro={bloqueo === "sin-sesion" ? () => entrarY(visible > 0 ? visible : null) : undefined} /> : null}
        {vacia ? <Text style={{ color: p.tinta, fontFamily: fonts.sans, fontSize: 17, lineHeight: 25, marginTop: 20 }}>{vacia}</Text> : null}
      </View>
      {lecturas.length > 0 ? (
        <View style={{ height: ALTO_INDICE, backgroundColor: p.fondo, borderBottomWidth: 1, borderColor: p.borde }}>
          <ScrollView ref={indice} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={tx.indice} {...fila.eventos} contentContainerStyle={{ gap: 8, paddingHorizontal: 22, alignItems: "center", height: ALTO_INDICE - 1 }}>
            {rotulos.map((rotulo, i) => (
              <View key={`${rotulo}-${i}`} onLayout={(evento) => pastillas.current.set(i, { x: evento.nativeEvent.layout.x, ancho: evento.nativeEvent.layout.width })}>
                <BotonLectura p={p} texto={rotulo} activo={i === visible} onPress={() => irA(i)} />
              </View>
            ))}
          </ScrollView>
          {fila.antes ? <MasLecturas p={p} lado="antes" onPress={() => fila.mover(-1)} /> : null}
          {fila.despues ? <MasLecturas p={p} lado="despues" onPress={() => fila.mover(1)} /> : null}
        </View>
      ) : null}
      <View onLayout={(evento) => { cuerpoY.current = evento.nativeEvent.layout.y; llegar(); }}>
        {lecturas.map((lectura, i) => (
          <View key={lectura.id} style={COLUMNA} onLayout={(evento) => { posiciones.current.set(i, evento.nativeEvent.layout.y); llegar(); }}>
            <Lectura p={p} lang={lang} lectura={lectura} elegida={eleccion[lectura.id] ?? 0} tamano={tamano} onEntrar={() => entrarY(i)} onElegir={(opcion) => setEleccion((previa) => elegirOpcion(lecturas, previa, lectura.id, opcion))}>
              {rotulos[i - 1] ? <BotonLectura p={p} texto={`← ${rotulos[i - 1]}`} label={`${tx.lecturaAnterior}: ${rotulos[i - 1]}`} onPress={() => irA(i - 1)} /> : null}
              {rotulos[i + 1] ? <BotonLectura p={p} texto={`${rotulos[i + 1]} →`} label={`${tx.lecturaSiguiente}: ${rotulos[i + 1]}`} onPress={() => irA(i + 1)} /> : null}
            </Lectura>
          </View>
        ))}
      </View>
      {hayTexto && dia.credito ? <View style={COLUMNA}><AvisoFuente p={p}>{textosPanel(lang).avisoTorresAmat}</AvisoFuente></View> : null}
    </ScrollView>
  );
}

/** Hacia dónde queda índice por ver, para enseñar la flecha de ese lado. */
function useFila(lista: React.RefObject<ScrollViewInstance | null>, animar: boolean) {
  const [x, setX] = useState(0);
  const [ancho, setAncho] = useState(0);
  const [total, setTotal] = useState(0);
  return {
    ancho,
    antes: x > 4,
    despues: ancho > 0 && x + ancho < total - 4,
    mover: (sentido: -1 | 1) => lista.current?.scrollTo({ x: Math.min(Math.max(x + sentido * ancho * 0.6, 0), Math.max(total - ancho, 0)), animated: animar }),
    eventos: {
      scrollEventThrottle: 32,
      onScroll: (evento: NativeSyntheticEvent<NativeScrollEvent>) => setX(evento.nativeEvent.contentOffset.x),
      onLayout: (evento: LayoutChangeEvent) => setAncho(evento.nativeEvent.layout.width),
      onContentSizeChange: (nuevo: number) => setTotal(nuevo),
    },
  };
}

/** La fila se desvanece bajo una flecha que la mueve. El lector de pantalla ya recorre las pestañas una a una. */
function MasLecturas({ p, lado, onPress }: { p: PaletaTexto; lado: "antes" | "despues"; onPress: () => void }) {
  const antes = lado === "antes";
  const colores = [`${p.fondo}00`, p.fondo] as const;
  return (
    <Pressable testID={`mas-${lado}`} accessible={false} focusable={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden onPress={onPress} style={{ position: "absolute", top: 0, bottom: 0, width: 64, ...(antes ? { left: 0 } : { right: 0 }) }}>
      <LinearGradient colors={colores} locations={[0, 0.55]} start={{ x: antes ? 1 : 0, y: 0 }} end={{ x: antes ? 0 : 1, y: 0 }} style={{ flex: 1, justifyContent: "center", alignItems: antes ? "flex-start" : "flex-end", paddingHorizontal: 10 }}>
        {antes ? <FlechaAtras color={p.numero} /> : <Icono nombre="chevron" size={18} color={p.numero} />}
      </LinearGradient>
    </Pressable>
  );
}

/** Misa u opción de lectura. La elegida va en negrita y las otras se leen como un enlace. */
function Opcion({ p, texto, label, elegida, onPress }: { p: PaletaTexto; texto: string; label?: string; elegida: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: elegida }} onPress={onPress} style={{ minHeight: 44, maxWidth: "100%", justifyContent: "center" }}>
      <Text style={{ color: elegida ? p.tinta : p.suave, fontFamily: elegida ? fonts.medium : fonts.sans, fontWeight: elegida ? "600" : "400", fontSize: 14, lineHeight: 19, textDecorationLine: elegida ? "none" : "underline", textDecorationColor: p.numero }}>{texto}</Text>
    </Pressable>
  );
}

function Lectura({ p, lang, lectura, elegida, tamano, onEntrar, onElegir, children }: { p: PaletaTexto; lang: Idioma; lectura: LecturaServida; elegida: number; tamano: number; onEntrar: () => void; onElegir: (opcion: number) => void; children: React.ReactNode }) {
  const tx = textosLectura(lang);
  const opcion = lectura.opciones[elegida] ?? lectura.opciones[0];
  const nota = { color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, marginTop: 4 } as const;
  return (
    <View style={{ paddingTop: 18, paddingBottom: 16 }}>
      <Rotulo p={p}>{nombreDeLectura(lectura.tipo, lang)}</Rotulo>
      {opcion ? <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, marginTop: 2 }}>{opcion.referencia}</Text> : null}
      {lectura.opciones.length > 1 ? (
        <View accessibilityLabel={tx.opciones} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>
          {lectura.opciones.map((item, i) => {
            const completa = `${nombreDeOpcion(item, lang)}: ${item.referencia}`;
            // La referencia de la elegida ya está en el título.
            return <Opcion key={`${item.audioId}-${i}`} p={p} texto={item === opcion ? nombreDeOpcion(item, lang) : completa} label={completa} elegida={item === opcion} onPress={() => onElegir(i)} />;
          })}
        </View>
      ) : null}
      {opcion?.versiculos ? (
        <>
          {opcion.numeracionDistinta ? <Text style={nota}>{tx.numeracion}</Text> : null}
          {opcion.otraRecension ? <Text style={nota}>{tx.recension}</Text> : null}
          <View style={{ marginTop: 10 }}><Versiculos p={p} lang={lang} versiculos={opcion.versiculos} audio={opcion.audio} tamano={tamano} /></View>
        </>
      ) : opcion?.estado === "bloqueada" && opcion.motivo?.codigo === "sin-sesion" ? (
        <Opcion p={p} texto={tx.registroLectura} label={`${tx.registroLectura}: ${opcion.referencia}`} elegida={false} onPress={onEntrar} />
      ) : (
        <Text style={nota}>{opcion?.estado === "bloqueada" ? tx.bloqueada : (opcion?.motivo?.texto ?? lectura.motivo?.texto ?? tx.noDisponible)}</Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 20 }}>
        {opcion ? <Escuchar p={p} lang={lang} episodios={opcion.episodios} versiculos={opcion.versiculos} nombre={opcion.referencia} cerrados={opcion.audioCerrado} /> : null}
        {children}
      </View>
    </View>
  );
}
