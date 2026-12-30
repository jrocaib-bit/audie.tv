import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { obraDeEpisodio, obraWebp } from "../../../../packages/content/src/obras-visibles";
import { textosCuentaSuscripcion } from "../compras/textos";
import { olvidarVuelta } from "../lecturas/vuelta";
import { dark, fonts } from "../theme";
import { subCuenta, textosCuentaLecturas, tituloCuenta, tx } from "../textos";
import { Pulsable } from "../ui/Pulsable";
import { CuentaForm } from "../ui/CuentaForm";
import { ObraMarco } from "../ui/ObraMarco";
import { TecladoHoja } from "../ui/TecladoHoja";
import { useTema } from "../ui/tema";

const c = dark;
const obra = obraDeEpisodio("gn-01");
const PORTADA = obra ? obraWebp(obra) : "";

/**
 * Hoja para crear la cuenta o entrar. Al aparecer la sesión, el layout la cierra y arranca lo pendiente.
 * Con `para=lecturas` o `para=suscripcion` se cierra ella misma: debajo está lo que se quería leer o comprar.
 */
export default function Cuenta() {
  const { lang, library } = useTema();
  const t = tx(lang);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { para } = useLocalSearchParams<{ para?: string }>();
  const paraLeer = para === "lecturas";
  const paraComprar = para === "suscripcion";
  const textos = paraLeer ? textosCuentaLecturas(lang) : paraComprar ? textosCuentaSuscripcion(lang) : { titulo: tituloCuenta(lang), sub: subCuenta(lang) };
  const alAbrir = useRef(library.sesion);
  useEffect(() => {
    // Con el enlace del correo, encima está la pantalla que lo recibe, y es ella la que vuelve.
    if ((!paraLeer && !paraComprar) || path !== "/cuenta" || !library.sesion || library.sesion === alAbrir.current) return;
    alAbrir.current = library.sesion;
    // Con un episodio pendiente, es el layout quien cierra la hoja.
    if (paraComprar && library.pendiente) return;
    if (router.canGoBack()) router.back();
    else router.replace(paraComprar ? "/suscripcion" : "/lecturas");
  }, [paraLeer, paraComprar, path, library.sesion, library.pendiente, router]);
  // Al cerrar la hoja, se haya entrado o no, ya no queda ninguna vuelta por hacer.
  useEffect(() => () => void olvidarVuelta(AsyncStorage), []);
  return (
    <TecladoHoja style={{ backgroundColor: c.gallery }} contentContainerStyle={{ padding: 20, paddingTop: 20, paddingBottom: insets.bottom + 20, gap: 20, flexGrow: 1 }}>
      <ObraMarco src={PORTADA} style={{ height: 200, borderRadius: 24 }} />
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.serif, fontSize: 32, lineHeight: 36 }}>{textos.titulo}</Text>
        <Text style={{ color: c.muted, fontFamily: fonts.sans, fontSize: 16 }}>{textos.sub}</Text>
      </View>
      <CuentaForm lang={lang} ubicacion="cuenta" />
      <Pulsable
        onPress={() => {
          library.setPendiente(null);
          router.back();
        }}
        label={t.ahoraNo}
        style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 16 }}>{t.ahoraNo}</Text>
      </Pulsable>
    </TecladoHoja>
  );
}
