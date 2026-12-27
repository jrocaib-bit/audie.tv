import {
  PALETA_TEXTO,
  acotarFecha,
  bloqueoDeMisa,
  dentroDeRango,
  diasCortos,
  elegirOpcion,
  fechaLarga,
  fechaPedida,
  fechaSinDia,
  misaInicial,
  motivoDeMisaVacia,
  nombreDeColor,
  nombreDeLectura,
  nombreDeOpcion,
  nombreDeRango,
  rotulosDelIndice,
  semanaDe,
  sumarDias,
  textosLectura,
  textosPanel,
  type Eleccion,
  type LecturaServida,
  type LecturasDelDia,
} from "@audite/domain";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { Calendario, CeldaDia, FlechaAtras, abrirLinea } from "../lecturas/calendario";
import { Aviso, AvisoCopia, AvisoCuenta, BotonLectura, COLUMNA, CabeceraLectura, ControlesTexto, Escuchar, PuntoColor, Rotulo, Versiculos, type Idioma, type PaletaTexto } from "../lecturas/piezas";
import { useDia, useHoyMadrid, usePreferenciasTexto, useRangoLecturas } from "../lecturas/useLecturas";
import { fonts } from "../theme";
import { useMovimientoReducido, useTema } from "../ui/tema";

const ALTO_INDICE = 64;

/** Lecturas de la misa de un día: `/lecturas?fecha=AAAA-MM-DD`. */
export default function LecturasDelDiaPantalla() {
  const { lang } = useTema();
  const router = useRouter();
  const tx = textosLectura(lang);
  const hoy = useHoyMadrid();
  const parametros = useLocalSearchParams<{ fecha?: string }>();
  const fecha = fechaPedida(parametros.fecha, hoy);
  const { tamano, modo, cambiarTamano, alternarModo } = usePreferenciasTexto();
  const p = PALETA_TEXTO[modo];
  const rango = useRangoLecturas();
  const { resultado, reintentar } = useDia(fecha, lang);
  const [calendario, setCalendario] = useState(false);
  const semana = semanaDe(fecha);
  const cortos = diasCortos(lang);
  const estado = resultado?.estado;

  const irADia = (dia: string) => {
    setCalendario(false);
    router.setParams({ fecha: dia });
  };
  const irASemana = (delta: number) => irADia(rango ? acotarFecha(sumarDias(fecha, delta), rango) : sumarDias(fecha, delta));
  const fuera = (dia: string) => (rango ? !dentroDeRango(dia, rango) : false);

  const cabecera = (
    <View style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <Rotulo p={p}>{tx.lecturasDelDia}</Rotulo>
        <ControlesTexto p={p} lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
      </View>
      <View style={{ flexDirection: "row", gap: 2, marginTop: 14 }}>
        {semana.map((dia, i) => <CeldaDia key={dia} p={p} lang={lang} dia={dia} hoy={hoy} fecha={fecha} rango={rango} corto={cortos[i]} alto={64} onElegir={irADia} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        <BotonLectura p={p} label={tx.semanaAnterior} disabled={fuera(sumarDias(semana[0]!, -1))} onPress={() => irASemana(-7)}><FlechaAtras color={p.tinta} /></BotonLectura>
        <BotonLectura p={p} icono="chevron" label={tx.semanaSiguiente} disabled={fuera(sumarDias(semana[6]!, 1))} onPress={() => irASemana(7)} />
        <BotonLectura p={p} texto={calendario ? tx.cerrarCalendario : tx.calendario} expandido={calendario} onPress={() => setCalendario((abierto) => !abierto)} />
        {fecha !== hoy && !fuera(hoy) ? <BotonLectura p={p} texto={tx.hoy} label={tx.volverHoy} onPress={() => irADia(hoy)} /> : null}
      </View>
      {calendario ? <Calendario key={fecha} p={p} lang={lang} fecha={fecha} hoy={hoy} rango={rango} onElegir={irADia} /> : null}
      <Text style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 16, marginTop: 24 }}>{abrirLinea(fechaLarga(fecha, lang))}</Text>
    </View>
  );

  if (estado?.tipo === "listo") {
    return (
      <>
        <CabeceraLectura p={p} />
        <Dia key={estado.dia.fecha} p={p} lang={lang} dia={estado.dia} tamano={tamano} cabecera={cabecera} aviso={<AvisoCopia p={p} lang={lang} aviso={resultado!.aviso} />} onReintentar={reintentar} />
      </>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: p.fondo }} contentContainerStyle={[COLUMNA, { paddingBottom: 60 }]}>
      <CabeceraLectura p={p} />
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

function Dia({ p, lang, dia, tamano, cabecera, aviso, onReintentar }: { p: PaletaTexto; lang: Idioma; dia: LecturasDelDia; tamano: number; cabecera: React.ReactNode; aviso: React.ReactNode; onReintentar: () => void }) {
  const tx = textosLectura(lang);
  const reducir = useMovimientoReducido();
  const [misaId, setMisaId] = useState(() => misaInicial(dia.misas)?.id ?? "");
  const [eleccion, setEleccion] = useState<Eleccion>({});
  const [visible, setVisible] = useState(0);
  const lista = useRef<ScrollViewInstance>(null);
  const indice = useRef<ScrollViewInstance>(null);
  const cuerpoY = useRef(0);
  const posiciones = useRef(new Map<number, number>());
  const pastillas = useRef(new Map<number, number>());
  const misa = dia.misas.find((item) => item.id === misaId) ?? dia.misas[0];
  const vacia = misa ? motivoDeMisaVacia(misa) : null;
  const lecturas = vacia ? [] : (misa?.lecturas ?? []);
  const rotulos = rotulosDelIndice(lecturas, lang);
  const bloqueo = misa ? bloqueoDeMisa(misa) : null;
  const hayTexto = lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.versiculos));
  const rango = nombreDeRango(dia.celebracion.rango, lang);
  const color = misa?.color ?? dia.color;
  const suave = { color: p.suave, fontFamily: fonts.sans, fontSize: 16, lineHeight: 23 } as const;

  const irA = (i: number) => {
    setVisible(i);
    lista.current?.scrollTo({ y: Math.max(0, cuerpoY.current + (posiciones.current.get(i) ?? 0) - ALTO_INDICE), animated: !reducir });
  };
  useEffect(() => {
    indice.current?.scrollTo({ x: Math.max(0, (pastillas.current.get(visible) ?? 0) - 22), animated: !reducir });
  }, [visible, reducir]);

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
      <View style={COLUMNA}>
        {cabecera}
        <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 32, lineHeight: 37, marginTop: 2 }}>{dia.celebracion.nombre}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 10 }}>
          {rango ? <Text style={suave}>{rango}</Text> : null}
          <PuntoColor color={color} borde={p.suave} />
          <Text style={suave}>{nombreDeColor(color, lang)}</Text>
        </View>
        {dia.otrasCelebraciones.length > 0 ? <Text style={[suave, { marginTop: 6 }]}>{tx.tambien}: {dia.otrasCelebraciones.map((otra) => otra.nombre).join(". ")}</Text> : null}
        {dia.notas.map((nota) => <Text key={nota} style={[suave, { marginTop: 6 }]}>{nota}</Text>)}
        {aviso}
        {dia.misas.length > 1 ? (
          <View accessibilityLabel={tx.misas} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
            {dia.misas.map((item) => <BotonLectura key={item.id} p={p} texto={item.nombre} activo={item.id === misa?.id} onPress={() => { posiciones.current.clear(); setMisaId(item.id); setEleccion({}); setVisible(0); }} />)}
          </View>
        ) : null}
        {bloqueo ? <AvisoCuenta p={p} lang={lang} motivo={bloqueo} onReintentar={onReintentar} /> : null}
        {hayTexto && dia.credito ? <Text testID="aviso-fuente" style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, marginTop: 20 }}>{textosPanel(lang).avisoTorresAmat}</Text> : null}
        {vacia ? <Text style={{ color: p.tinta, fontFamily: fonts.sans, fontSize: 17, lineHeight: 25, marginTop: 28 }}>{vacia}</Text> : null}
      </View>
      {lecturas.length > 0 ? (
        <View style={{ height: ALTO_INDICE, marginTop: 14, backgroundColor: p.fondo, borderBottomWidth: 1, borderColor: p.borde }}>
          <ScrollView ref={indice} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={tx.indice} contentContainerStyle={{ gap: 8, paddingHorizontal: 22, alignItems: "center", height: ALTO_INDICE - 1 }}>
            {rotulos.map((rotulo, i) => (
              <View key={`${rotulo}-${i}`} onLayout={(evento) => pastillas.current.set(i, evento.nativeEvent.layout.x)}>
                <BotonLectura p={p} texto={rotulo} activo={i === visible} onPress={() => irA(i)} />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View onLayout={(evento) => { cuerpoY.current = evento.nativeEvent.layout.y; }}>
        {lecturas.map((lectura, i) => (
          <View key={lectura.id} style={COLUMNA} onLayout={(evento) => posiciones.current.set(i, evento.nativeEvent.layout.y)}>
            <Lectura p={p} lang={lang} lectura={lectura} elegida={eleccion[lectura.id] ?? 0} tamano={tamano} onElegir={(opcion) => setEleccion((previa) => elegirOpcion(lecturas, previa, lectura.id, opcion))}>
              {rotulos[i - 1] ? <BotonLectura p={p} texto={`← ${rotulos[i - 1]}`} label={`${tx.lecturaAnterior}: ${rotulos[i - 1]}`} onPress={() => irA(i - 1)} /> : null}
              {rotulos[i + 1] ? <BotonLectura p={p} texto={`${rotulos[i + 1]} →`} label={`${tx.lecturaSiguiente}: ${rotulos[i + 1]}`} onPress={() => irA(i + 1)} /> : null}
            </Lectura>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Lectura({ p, lang, lectura, elegida, tamano, onElegir, children }: { p: PaletaTexto; lang: Idioma; lectura: LecturaServida; elegida: number; tamano: number; onElegir: (opcion: number) => void; children: React.ReactNode }) {
  const tx = textosLectura(lang);
  const opcion = lectura.opciones[elegida] ?? lectura.opciones[0];
  const nota = { color: p.suave, fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, marginTop: 10 } as const;
  return (
    <View style={{ paddingTop: 34 }}>
      <Rotulo p={p}>{nombreDeLectura(lectura.tipo, lang)}</Rotulo>
      {opcion ? <Text accessibilityRole="header" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 25, lineHeight: 31, marginTop: 4 }}>{opcion.referencia}</Text> : null}
      {lectura.opciones.length > 1 ? (
        <View accessibilityLabel={tx.opciones} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
          {lectura.opciones.map((item, i) => <BotonLectura key={`${item.audioId}-${i}`} p={p} texto={`${nombreDeOpcion(item, lang)}: ${item.referencia}`} activo={item === opcion} onPress={() => onElegir(i)} />)}
        </View>
      ) : null}
      {opcion?.versiculos ? (
        <>
          {opcion.numeracionDistinta ? <Text style={nota}>{tx.numeracion}</Text> : null}
          {opcion.otraRecension ? <Text style={nota}>{tx.recension}</Text> : null}
          <View style={{ marginTop: 16 }}><Versiculos p={p} lang={lang} versiculos={opcion.versiculos} audio={opcion.audio} tamano={tamano} /></View>
        </>
      ) : (
        <Text style={nota}>{opcion?.estado === "bloqueada" ? tx.bloqueada : (opcion?.motivo?.texto ?? lectura.motivo?.texto ?? tx.noDisponible)}</Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 20 }}>
        {opcion ? <Escuchar p={p} lang={lang} episodios={opcion.episodios} nombre={opcion.referencia} /> : null}
        {children}
      </View>
    </View>
  );
}
