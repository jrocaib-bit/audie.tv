import {
  COLOR_HEX,
  PALETA_TEXTO,
  TAMANOS_TEXTO,
  corteAntes,
  entradasDeAudio,
  textosLectura,
  textosPanel,
  versiculoQueSuena,
  type AudioLectura,
  type ColorLiturgico,
  type ModoTexto,
  type VersiculoLectura,
} from "@audite/domain";
import { Stack, useRouter, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { LETRA } from "../libros/estilos";
import { tx } from "../textos";
import { fonts } from "../theme";
import { Icono, type NombreIcono } from "../ui/Icono";
import { useDelTiempo } from "../state";
import { useTema } from "../ui/tema";
import { useReproducir } from "../ui/useReproducir";
import type { AvisoLectura } from "./almacen";

export type PaletaTexto = (typeof PALETA_TEXTO)[ModoTexto];
export type Idioma = "es" | "en";
/** Ancho cómodo de la columna en tabletas y en web. */
export const COLUMNA: ViewStyle = { width: "100%", maxWidth: 680, alignSelf: "center", paddingHorizontal: 22 };

export function FlechaAtras({ color }: { color: string }) {
  return (
    <View style={{ transform: [{ rotate: "180deg" }] }}>
      <Icono nombre="chevron" size={18} color={color} />
    </View>
  );
}

/**
 * Adónde lleva «Atrás» si la pantalla se abrió directamente y no hay nada detrás. Null si hay pantalla anterior.
 * Va en la pantalla y se decide al montarla: más tarde, otra pantalla encima haría creer que ya hay adónde volver.
 */
export function useVolver(inicio: Href): Href | null {
  const router = useRouter();
  const [directa] = useState(() => !router.canGoBack());
  return directa ? inicio : null;
}

/** La barra de navegación sigue el modo de lectura. Sin pantalla anterior pone su propio botón de volver. */
export function CabeceraLectura({ p, volver }: { p: PaletaTexto; volver: Href | null }) {
  const { lang } = useTema();
  const router = useRouter();
  return (
    <Stack.Screen
      options={{
        headerStyle: { backgroundColor: p.fondo },
        headerTintColor: p.tinta,
        contentStyle: { backgroundColor: p.fondo },
        ...(volver ? { headerLeft: () => <BotonLectura p={p} sinBorde label={tx(lang).atras} onPress={() => router.replace(volver)}><FlechaAtras color={p.tinta} /></BotonLectura> } : {}),
      }}
    />
  );
}

type PropsBoton = { p: PaletaTexto; texto?: string; icono?: NombreIcono; label?: string; onPress: () => void; activo?: boolean; expandido?: boolean; disabled?: boolean; sinBorde?: boolean; style?: StyleProp<ViewStyle>; children?: React.ReactNode };

/** Botón de las pantallas de lectura. Usa la paleta del texto porque el fondo puede ser claro. */
export function BotonLectura({ p, texto, icono, label, onPress, activo, expandido, disabled, sinBorde, style, children }: PropsBoton) {
  const tinta = activo ? p.fondo : p.tinta;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: activo, disabled, expanded: expandido }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: 44, minWidth: 44, borderRadius: 22, borderWidth: 1, borderColor: activo ? p.numero : sinBorde ? "transparent" : p.borde, backgroundColor: activo ? p.numero : pressed ? p.actual : "transparent", maxWidth: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: texto ? 16 : 0, paddingVertical: texto ? 8 : 0, opacity: disabled ? 0.4 : 1 },
        style,
      ]}
    >
      {icono ? <Icono nombre={icono} size={18} color={tinta} /> : null}
      {texto ? <Text style={{ color: tinta, fontFamily: fonts.medium, fontSize: 15, flexShrink: 1 }}>{texto}</Text> : null}
      {children}
    </Pressable>
  );
}

export function ControlesTexto({ p, lang, tamano, modo, onTamano, onModo }: { p: PaletaTexto; lang: Idioma; tamano: number; modo: ModoTexto; onTamano: (delta: -1 | 1) => void; onModo: () => void }) {
  const tx = textosPanel(lang);
  return (
    <View style={{ flexDirection: "row" }}>
      <BotonLectura p={p} sinBorde label={tx.menos} disabled={tamano === 0} onPress={() => onTamano(-1)}>
        <Text maxFontSizeMultiplier={1.3} style={{ color: p.tinta, fontFamily: fonts.medium, fontSize: 14 }}>A</Text>
      </BotonLectura>
      <BotonLectura p={p} sinBorde label={tx.mas} disabled={tamano === TAMANOS_TEXTO.length - 1} onPress={() => onTamano(1)}>
        <Text maxFontSizeMultiplier={1.3} style={{ color: p.tinta, fontFamily: fonts.medium, fontSize: 20 }}>A</Text>
      </BotonLectura>
      <BotonLectura p={p} sinBorde icono={modo === "noche" ? "hoy" : "luna"} label={modo === "noche" ? tx.modoDia : tx.modoNoche} onPress={onModo} />
    </View>
  );
}

export function PuntoColor({ color, borde }: { color: ColorLiturgico; borde: string }) {
  return <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: borde, backgroundColor: COLOR_HEX[color] }} />;
}

export function Rotulo({ p, children }: { p: PaletaTexto; children: string }) {
  return <Text style={{ color: p.numero, fontFamily: fonts.medium, fontSize: 12, fontWeight: "600", letterSpacing: 1.6, textTransform: "uppercase" }}>{children}</Text>;
}

/** Versículos en columna. Resalta el que suena solo si hay tiempos de ese episodio. */
export function Versiculos({ p, lang, versiculos, audio, tamano }: { p: PaletaTexto; lang: Idioma; versiculos: VersiculoLectura[]; audio: AudioLectura | null; tamano: number }) {
  const { library } = useTema();
  const tx = textosLectura(lang);
  const letra = TAMANOS_TEXTO[tamano] ?? TAMANOS_TEXTO[1];
  // El tiempo va en el reloj aparte del reproductor: solo se repinta cuando cambia el versículo que suena.
  const actual = useDelTiempo((segundo) => versiculoQueSuena({ versiculos, audio }, library.cargadoId ? { id: library.cargadoId, segundo } : null));
  return (
    <View testID="versiculos">
      {versiculos.map((versiculo, i) => {
        const corte = corteAntes(versiculos, i);
        return (
          <View key={`${versiculo.ref}-${i}`} style={{ marginTop: corte === "salto" ? letra * 0.8 : 0 }}>
            {corte === "capitulo" ? <Text style={{ color: p.numero, fontFamily: LETRA, fontSize: letra * 0.8, marginTop: letra * 1.2, marginBottom: letra * 0.4 }}>{versiculo.episodio.startsWith("sal-") ? tx.salmo : tx.capitulo} {versiculo.cap}</Text> : null}
            <Text
              accessibilityLabel={`${tx.versiculo} ${versiculo.v}. ${versiculo.texto}`}
              accessibilityState={i === actual ? { selected: true } : undefined}
              style={{ color: p.tinta, fontFamily: LETRA, fontSize: letra, lineHeight: Math.round(letra * 1.68), marginHorizontal: -6, paddingHorizontal: 6, paddingVertical: letra * 0.18, borderRadius: 6, backgroundColor: i === actual ? p.actual : "transparent" }}
            >
              <Text style={{ color: p.numero, fontFamily: fonts.medium, fontSize: Math.round(letra * 0.62) }}>{versiculo.v}{"  "}</Text>
              {versiculo.texto}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** De dónde sale el texto. Va al final, después de lo leído. */
export function AvisoFuente({ p, children }: { p: PaletaTexto; children: string }) {
  return <Text testID="aviso-fuente" style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, marginTop: 32 }}>{children}</Text>;
}

/** Aviso discreto de que se está leyendo la copia del dispositivo. */
export function AvisoCopia({ p, lang, aviso }: { p: PaletaTexto; lang: Idioma; aviso: AvisoLectura }) {
  if (!aviso) return null;
  const tx = textosLectura(lang);
  return (
    <View testID="aviso-copia" accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 16 }}>
      <Icono nombre="descarga" size={16} color={p.suave} />
      <Text style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, flex: 1 }}>{aviso === "sin-red" ? tx.sinRed : tx.sinActualizar}</Text>
    </View>
  );
}

/** `registro`: acceso desde las lecturas del día, que son gratis con cuenta. Con él, el aviso lo explica. */
export function AvisoCuenta({ p, lang, motivo, onReintentar, registro }: { p: PaletaTexto; lang: Idioma; motivo: "sin-sesion" | "sin-permiso" | "temporal"; onReintentar: () => void; registro?: () => void }) {
  const router = useRouter();
  const tx = textosLectura(lang);
  const texto = motivo === "sin-sesion" ? (registro ? tx.registro : tx.sinSesion) : motivo === "sin-permiso" ? tx.sinPermiso : tx.temporal;
  return (
    <View testID={`bloqueo-${motivo}`} style={{ marginTop: 24, borderRadius: 22, padding: 18, gap: 14, backgroundColor: p.actual }}>
      <Text style={{ color: p.tinta, fontFamily: fonts.sans, fontSize: 17, lineHeight: 24 }}>{texto}</Text>
      {motivo === "temporal" ? (
        <BotonLectura p={p} texto={tx.reintentar} onPress={onReintentar} style={{ alignSelf: "flex-start" }} />
      ) : (
        <Pressable accessibilityRole="button" onPress={registro ?? (() => router.push(motivo === "sin-sesion" ? "/cuenta" : "/suscripcion"))} style={{ alignSelf: "flex-start", minHeight: 48, borderRadius: 24, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#E0C48A" }}>
          <Text style={{ color: "#100E0C", fontFamily: fonts.medium, fontSize: 16, fontWeight: "600" }}>{motivo === "sin-sesion" ? (registro ? tx.registroAccion : tx.entrar) : tx.prueba}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Aviso({ p, texto, accion, onAccion }: { p: PaletaTexto; texto: string; accion?: string; onAccion?: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingVertical: 32, gap: 16, alignItems: "flex-start" }}>
      <Text style={{ color: p.tinta, fontFamily: fonts.sans, fontSize: 17, lineHeight: 25 }}>{texto}</Text>
      {accion && onAccion ? <BotonLectura p={p} texto={accion} onPress={onAccion} /> : null}
    </View>
  );
}

/**
 * Un botón por episodio. Los que todavía no tienen audio en la app lo dicen. Empieza en el primer versículo del pasaje
 * o, sin tiempos, por el principio del episodio. `cargando`: aún no se sabe si hay tiempos. `cerrados`: se leen, pero su
 * audio es Premium, y el botón lo dice.
 */
export function Escuchar({ p, lang, episodios, versiculos, nombre, cargando, cerrados = [] }: { p: PaletaTexto; lang: Idioma; episodios: readonly string[]; versiculos: readonly VersiculoLectura[] | undefined; nombre: string; cargando?: boolean; cerrados?: readonly string[] }) {
  const { library } = useTema();
  const reproducir = useReproducir();
  const tx = textosLectura(lang);
  if (episodios.length === 0) return null;
  const grabados = entradasDeAudio(episodios, versiculos).filter(({ id }) => library.catalog.episodes.some((episodio) => episodio.id === id));
  if (grabados.length === 0) return <Text style={{ color: p.suave, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 }}>{tx.enPreparacion}</Text>;
  return (
    <>
      {grabados.map(({ id, segundo = 0 }) => {
        const accion = episodios.length > 1 ? tx.escucharParte(episodios.indexOf(id) + 1, episodios.length) : tx.escucharEpisodio;
        const texto = cerrados.includes(id) ? tx.soloPremium(accion) : accion;
        return <BotonLectura key={id} p={p} icono="play" texto={texto} label={`${texto}. ${nombre}`} disabled={cargando} onPress={() => reproducir(id, { segundo, contexto: { tipo: "libro", id: id.split("-")[0] ?? "" } })} style={{ opacity: 1 }} />;
      })}
    </>
  );
}
