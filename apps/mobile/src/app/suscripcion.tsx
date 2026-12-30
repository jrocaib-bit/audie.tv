import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { obraDeEpisodio, obraWebp } from "../../../../packages/content/src/obras-visibles";
import { etiquetaDeLanzamiento, eventosDePaywall, letraDeLanzamiento, pideSuscripcion } from "@audite/domain";
import { sesionApp } from "../auth";
import { IDS_APPLE, PURCHASES_ENABLED } from "../compras/config";
import { escucharCompras, type EventoCompra } from "../compras/eventos";
import { comprarNativo, leerTienda, restaurarCompras } from "../compras/storekit";
import { TEXTOS_PAYWALL, textoDeEvento, textoDeRestauracion } from "../compras/textos";
import { ahorroAnual, TIENDA_DEMO, lineasDePaywall, pedirCompra, puedeComprar, textoRenovacion, urlCondiciones, urlPrivacidad, type EntornoPrecio, type LineaPrecio } from "../compras/tienda";
import { medir } from "../medicion";
import { useMobileLibrary } from "../state";
import { fonts } from "../theme";
import { tx } from "../textos";
import { Boton, BotonRedondo } from "../ui/Basicos";
import { ObraMarco } from "../ui/ObraMarco";
import { Pulsable } from "../ui/Pulsable";
import { dark } from "../theme";

const noche = "#100E0C";
const crema = "#F4ECE2";
const oro = "#C9A96E";
const muted = "#B7AB9C";
const obraPortada = obraDeEpisodio("gn-15");
const PORTADA = obraPortada ? obraWebp(obraPortada) : "";

function entornoDe(): EntornoPrecio {
  if (Platform.OS === "web") return "web";
  if (__DEV__) return "dev";
  return "tienda";
}

export default function SuscripcionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ tienda?: string; reto?: string }>();
  const demo = parametros.tienda === "demo";
  const es = useMobileLibrary().settings.uiLocale !== "en";
  const reto = Array.isArray(parametros.reto) ? parametros.reto[0] : parametros.reto;
  const etiqueta = etiquetaDeLanzamiento(es ? "es" : "en");
  const letra = letraDeLanzamiento(es ? "es" : "en");
  const [plan, setPlan] = useState<LineaPrecio["plan"]>("anual");
  const [lineas, setLineas] = useState<LineaPrecio[]>(() => lineasDePaywall({
    entorno: demo ? "tienda" : entornoDe(),
    tienda: demo ? TIENDA_DEMO : null,
  }));
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [activada, setActivada] = useState(false);
  const [falloPrecios, setFalloPrecios] = useState(false);
  const [intento, setIntento] = useState(0);
  /** Lo que se está comprando desde aquí. El bus también trae renovaciones, y esas no son una compra nueva. */
  const comprando = useRef<LineaPrecio | null>(null);
  const elegida = lineas.find((linea) => linea.plan === plan) ?? lineas[1] ?? lineas[0];
  const lang = es ? "es" : "en";
  const p = TEXTOS_PAYWALL[lang];

  useEffect(() => {
    if (demo || entornoDe() !== "tienda") return;
    let vivo = true;
    void leerTienda(IDS_APPLE).catch(() => null).then((tienda) => {
      if (!vivo) return;
      const leidas = lineasDePaywall({ entorno: "tienda", tienda });
      setLineas(leidas);
      setFalloPrecios(!leidas.every(puedeComprar));
    });
    return () => { vivo = false; };
  }, [demo, intento]);

  useEffect(() => escucharCompras((evento: EventoCompra) => {
    if (evento.tipo === "verificada" && evento.activo) setActivada(true);
    const linea = comprando.current;
    if (!linea) return;
    setAviso(textoDeEvento(evento, lang));
    // Sigue en marcha si espera una aprobación o si se va a reintentar la verificación.
    const sigue = evento.tipo === "pendiente" || (evento.tipo === "error" && (evento.error === "red" || evento.error === "servidor"));
    if (!sigue) comprando.current = null;
    if (evento.tipo !== "verificada" || !evento.activo) return;
    if (linea.pruebaDias && eventosDePaywall(PURCHASES_ENABLED, "probar")) medir("trial_started", { plan: linea.plan });
    if (eventosDePaywall(PURCHASES_ENABLED, "comprar")) medir("purchase_completed", { plan: linea.plan });
  }), [lang]);

  useEffect(() => {
    if (eventosDePaywall(PURCHASES_ENABLED, "ver")) medir("paywall_view", { origen: "app" });
  }, []);

  function elegir(siguiente: LineaPrecio["plan"]) {
    setPlan(siguiente);
    if (eventosDePaywall(PURCHASES_ENABLED, "plan")) medir("plan_selected", { plan: siguiente });
  }

  async function comprar() {
    if (!elegida || ocupado || !puedeComprar(elegida)) return;
    setOcupado(true);
    setAviso("");
    try {
      const sesion = await sesionApp();
      if (!sesion) {
        router.push("/cuenta?para=suscripcion");
        return;
      }
      comprando.current = elegida;
      await pedirCompra(PURCHASES_ENABLED, elegida.id, { requestPurchase: (id) => comprarNativo(id, sesion.userId) });
    } finally {
      setOcupado(false);
    }
  }

  async function restaurar() {
    if (ocupado) return;
    setOcupado(true);
    setAviso("");
    // El resultado de restaurar lo cuenta su propio mensaje.
    comprando.current = null;
    try {
      const resultado = await restaurarCompras();
      if (resultado.tipo === "error" && resultado.error === "sin-sesion") {
        router.push("/cuenta?para=suscripcion");
        return;
      }
      setAviso(textoDeRestauracion(resultado, lang));
    } finally {
      setOcupado(false);
    }
  }

  function reintentarPrecios() {
    setFalloPrecios(false);
    setIntento((n) => n + 1);
  }

  const prueba = elegida?.pruebaDias;
  const t = tx(lang);
  const conPrecio = puedeComprar(elegida);
  const cta = ocupado ? p.procesando : prueba ? (es ? `Empieza ${prueba} días gratis` : `Start ${prueba} days free`) : p.suscribirme;
  const mensaje = aviso || (conPrecio ? "" : falloPrecios ? p.sinPrecios : p.cargando);
  if (!pideSuscripcion(reto)) {
    return (
      <View style={{ flex: 1, backgroundColor: noche, paddingHorizontal: 22, paddingTop: insets.top + 12 }}>
        <BotonRedondo c={dark} nombre="cerrar" label={t.cerrar} onPress={() => router.back()} />
        <Text style={{ color: crema, fontFamily: fonts.serif, fontSize: 40, lineHeight: 44, marginTop: 24 }}>{es ? "Este reto es gratis." : "This challenge is free."}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: noche }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View>
          <ObraMarco src={PORTADA} style={{ height: 300 + insets.top }} />
          <LinearGradient colors={["rgba(16,14,12,0.55)", "transparent"]} locations={[0, 0.35]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none" />
          <View style={{ position: "absolute", top: insets.top + 8, left: 16 }}>
            <BotonRedondo c={dark} nombre="cerrar" label={t.cerrar} onPress={() => router.back()} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 22, gap: 18, marginTop: 20 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: oro, fontFamily: fonts.medium, fontSize: 12, letterSpacing: 2, textTransform: "uppercase" }}>Audite Premium</Text>
            <Text style={{ color: crema, fontFamily: fonts.serif, fontSize: 40, lineHeight: 44 }}>{es ? "La Biblia, de principio a fin." : "The Bible, from beginning to end."}</Text>
          </View>
          <View style={{ gap: 12 }}>
            {[...lineas].sort((a) => (a.plan === "anual" ? -1 : 1)).map((linea) => {
              const activo = linea.plan === plan;
              const anual = linea.plan === "anual";
              const periodo = anual ? (es ? "año" : "year") : (es ? "mes" : "month");
              const mensual = lineas.find((l) => l.plan === "mensual")?.precio ?? "";
              const ahorro = anual ? ahorroAnual(mensual, linea.precio) : null;
              return (
                <Pulsable key={linea.id} label={`${anual ? t.anual : t.mensual} ${linea.precio}/${periodo}`} selected={activo} haptica onPress={() => elegir(linea.plan)} style={{ borderWidth: anual ? 2 : 1, borderColor: activo ? oro : "#2E2924", borderRadius: anual ? 26 : 20, padding: anual ? 20 : 14, minHeight: 56, backgroundColor: activo ? "rgba(224,196,138,0.1)" : anual ? "#1B1815" : "transparent", gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: activo ? oro : muted, alignItems: "center", justifyContent: "center" }}>
                        {activo ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: oro }} /> : null}
                      </View>
                      <Text style={{ color: anual ? crema : muted, fontFamily: fonts.medium, fontSize: anual ? 18 : 16, fontWeight: "600" }}>{anual ? t.anual : t.mensual}</Text>
                    </View>
                    <Text style={{ color: anual ? crema : muted, fontFamily: fonts.serif, fontSize: anual ? 36 : 20 }}>{linea.precio ? `${linea.precio}/${periodo}` : "—"}</Text>
                  </View>
                  {anual && (linea.pruebaDias || ahorro) ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                      {linea.pruebaDias ? (
                        <View style={{ paddingHorizontal: 10, minHeight: 26, borderRadius: 13, backgroundColor: oro, justifyContent: "center" }}>
                          <Text style={{ color: noche, fontFamily: fonts.medium, fontSize: 12, fontWeight: "700" }}>{es ? `${linea.pruebaDias} días gratis` : `${linea.pruebaDias} days free`}</Text>
                        </View>
                      ) : null}
                      {ahorro ? (
                        <View style={{ paddingHorizontal: 10, minHeight: 26, borderRadius: 13, borderWidth: 1, borderColor: oro, justifyContent: "center" }}>
                          <Text style={{ color: oro, fontFamily: fonts.medium, fontSize: 12, fontWeight: "700" }}>{t.ahorra.replace("{n}", String(ahorro))}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {anual && etiqueta ? <Text style={{ color: oro, fontSize: 13, marginTop: 2 }}>{etiqueta}</Text> : null}
                  {anual && letra ? <Text style={{ color: muted, fontSize: 13 }}>{letra}</Text> : null}
                </Pulsable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 12, paddingTop: 8, gap: 4, backgroundColor: noche }}>
        {mensaje ? <Text accessibilityLiveRegion="polite" style={{ color: crema, textAlign: "center", marginBottom: 6 }}>{mensaje}</Text> : null}
        {activada ? (
          <Boton c={dark} texto={p.continuar} onPress={() => router.back()} />
        ) : falloPrecios && !conPrecio ? (
          <Boton c={dark} texto={p.reintentar} onPress={reintentarPrecios} />
        ) : (
          <Boton c={dark} texto={cta} disabled={ocupado || !conPrecio} onPress={() => void comprar()} />
        )}
        {elegida && conPrecio ? <Text style={{ color: muted, fontSize: 12, lineHeight: 16, textAlign: "center", marginTop: 6 }}>{textoRenovacion(lang, elegida)}</Text> : null}
        <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 20 }}>
          <Pulsable role="link" label={t.terminos} onPress={() => void Linking.openURL(urlCondiciones(lang))} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: oro, fontSize: 13 }}>{t.terminos}</Text>
          </Pulsable>
          <Pulsable role="link" label={t.privacidad} onPress={() => void Linking.openURL(urlPrivacidad(lang))} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: oro, fontSize: 13 }}>{t.privacidad}</Text>
          </Pulsable>
          <Pulsable label={t.restaurar} onPress={() => void restaurar()} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: crema, fontSize: 13 }}>{t.restaurar}</Text>
          </Pulsable>
        </View>
      </View>
    </View>
  );
}
