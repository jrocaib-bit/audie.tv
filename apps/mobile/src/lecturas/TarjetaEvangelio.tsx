import { evangelioDelDia, nombreDeColor, textosLectura, type LecturasDelDia } from "@audite/domain";
import { Text, View } from "react-native";
import { fonts } from "../theme";
import { SUPERFICIE } from "../ui/Basicos";
import { Icono } from "../ui/Icono";
import { Pulsable, type AccionAccesible } from "../ui/Pulsable";
import type { Paleta } from "../ui/tema";
import { PuntoColor } from "./piezas";

/** Acceso a las lecturas desde Hoy. Solo celebración, color y cita: no enseña texto bíblico. */
export function TarjetaEvangelio({ c, lang, dia, onPress, onMantener, acciones }: { c: Paleta; lang: "es" | "en"; dia: LecturasDelDia; onPress: () => void; onMantener?: () => void; acciones?: readonly AccionAccesible[] }) {
  const tx = textosLectura(lang);
  const { referencia, celebracion, color } = evangelioDelDia(dia);
  const nombreColor = nombreDeColor(color, lang);
  return (
    <Pulsable onPress={onPress} onLongPress={onMantener} acciones={acciones} label={[tx.evangelioDelDia, referencia, celebracion, nombreColor, tx.leerLecturas].filter(Boolean).join(". ")} escala={0.98} style={{ borderRadius: SUPERFICIE.radio, padding: 20, gap: 14, backgroundColor: c.card, flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={{ color: c.accent, fontFamily: fonts.medium, fontSize: 12, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase" }}>{tx.evangelioDelDia}</Text>
        {referencia ? <Text style={{ color: c.ink, fontFamily: fonts.medium, fontSize: 14, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase", marginTop: 5 }}>{referencia}</Text> : null}
        <Text style={{ color: c.ink, fontFamily: fonts.serif, fontSize: 22, lineHeight: 27 }}>{celebracion}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 }}>
          <PuntoColor color={color} borde={c.muted} />
          <Text style={{ color: c.muted, fontFamily: fonts.sans, fontSize: 14 }}>{nombreColor}</Text>
        </View>
      </View>
      <Icono nombre="chevron" size={20} color={c.accent} />
    </Pulsable>
  );
}
