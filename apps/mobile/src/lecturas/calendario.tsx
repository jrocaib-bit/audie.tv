import { dentroDeRango, diasCortos, fechaLarga, nombreDeMes, semanasDelMes, sumarMeses, textosLectura, type RangoFechas } from "@audite/domain";
import { useState } from "react";
import { Text, View } from "react-native";
import { fonts } from "../theme";
import { Icono } from "../ui/Icono";
import { BotonLectura, type Idioma, type PaletaTexto } from "./piezas";

/** Primera letra en mayúscula para una fecha que abre línea. */
export const abrirLinea = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Celda de un día. Las siete caben en 360 px. */
export function CeldaDia({ p, lang, dia, hoy, fecha, rango, corto, alto = 44, onElegir }: { p: PaletaTexto; lang: Idioma; dia: string; hoy: string; fecha: string; rango: RangoFechas | null; corto?: string; alto?: number; onElegir: (dia: string) => void }) {
  const activo = dia === fecha;
  const tinta = activo ? p.fondo : p.tinta;
  const nombre = fechaLarga(dia, lang);
  return (
    <BotonLectura
      p={p}
      activo={activo}
      sinBorde={dia !== hoy}
      disabled={rango ? !dentroDeRango(dia, rango) : false}
      label={dia === hoy ? `${nombre}. ${textosLectura(lang).hoy}` : nombre}
      onPress={() => onElegir(dia)}
      style={{ flex: 1, minWidth: 0, minHeight: alto, flexDirection: "column", gap: 4, borderRadius: corto ? 16 : 22, ...(dia === hoy && !activo ? { borderColor: p.numero } : {}) }}
    >
      {corto ? <Text maxFontSizeMultiplier={1.2} style={{ color: tinta, fontFamily: fonts.sans, fontSize: 12 }}>{corto}</Text> : null}
      <Text maxFontSizeMultiplier={1.2} style={{ color: tinta, fontFamily: fonts.medium, fontSize: corto ? 18 : 15 }}>{Number(dia.slice(8))}</Text>
    </BotonLectura>
  );
}

export function Calendario({ p, lang, fecha, hoy, rango, onElegir }: { p: PaletaTexto; lang: Idioma; fecha: string; hoy: string; rango: RangoFechas | null; onElegir: (dia: string) => void }) {
  const tx = textosLectura(lang);
  const [mes, setMes] = useState(fecha.slice(0, 7));
  return (
    <View style={{ marginTop: 14, borderRadius: 22, borderWidth: 1, borderColor: p.borde, padding: 10, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BotonLectura p={p} sinBorde label={tx.mesAnterior} disabled={rango ? mes <= rango.desde.slice(0, 7) : false} onPress={() => setMes(sumarMeses(mes, -1))}><FlechaAtras color={p.tinta} /></BotonLectura>
        <Text accessibilityLiveRegion="polite" style={{ color: p.tinta, fontFamily: fonts.serif, fontSize: 19 }}>{abrirLinea(nombreDeMes(mes, lang))}</Text>
        <BotonLectura p={p} sinBorde icono="chevron" label={tx.mesSiguiente} disabled={rango ? mes >= rango.hasta.slice(0, 7) : false} onPress={() => setMes(sumarMeses(mes, 1))} />
      </View>
      <View style={{ flexDirection: "row" }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {diasCortos(lang).map((dia) => <Text key={dia} maxFontSizeMultiplier={1.2} style={{ flex: 1, textAlign: "center", color: p.suave, fontFamily: fonts.sans, fontSize: 12 }}>{dia}</Text>)}
      </View>
      {semanasDelMes(mes).map((semana, i) => (
        <View key={`${mes}-${i}`} style={{ flexDirection: "row" }}>
          {semana.map((dia, j) => (dia ? <CeldaDia key={dia} p={p} lang={lang} dia={dia} hoy={hoy} fecha={fecha} rango={rango} onElegir={onElegir} /> : <View key={`hueco-${j}`} style={{ flex: 1 }} />))}
        </View>
      ))}
    </View>
  );
}

export function FlechaAtras({ color }: { color: string }) {
  return (
    <View style={{ transform: [{ rotate: "180deg" }] }}>
      <Icono nombre="chevron" size={18} color={color} />
    </View>
  );
}
