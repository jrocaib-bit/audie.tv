import { useFonts } from "expo-font";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, usePathname, useRouter } from "expo-router";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pendienteListo } from "../acceso";
import { EscuchaCompras } from "../compras/EscuchaCompras";
import { Platform, View } from "react-native";
import { fuenteGazpacho } from "../gazpacho";
import { useSesionDeLecturas } from "../lecturas/useLecturas";
import { MobileProvider } from "../state";
import { textoErrorAudio, tx } from "../textos";
import { MiniPlayer } from "../ui/MiniPlayer";
import { debeMostrarMini } from "../ui/mini";
import { PESTANAS, conBarra, pestanaActiva } from "../ui/pestanas";
import { HuecoInferiorContext, huecoInferior } from "../ui/barra-flotante";
import { TabBar, type PestanaDef } from "../ui/TabBar";
import { useTema } from "../ui/tema";
import { useEpisodioCargado } from "../ui/useHoy";
import { useCola } from "../ui/useCola";
import { useAuthEnlace } from "../ui/useAuthEnlace";
import { srcDeEpisodio, usePrecargaObras } from "../ui/usePrecargaObras";
import { vecino } from "../cola";
import { useReproducir } from "../ui/useReproducir";

function Shell() {
  const { c, lang, library } = useTema();
  const t = tx(lang);
  const path = usePathname();
  const router = useRouter();
  useSesionDeLecturas(lang);
  const cargado = useEpisodioCargado();
  const reproducir = useReproducir();
  const cola = useCola();
  const listoPendiente = pendienteListo(library.pendiente, Boolean(library.sesion));
  const enPestana = conBarra(path);
  const insets = useSafeAreaInsets();
  const conMini = debeMostrarMini({ path, cargado: Boolean(cargado), cerrado: library.reproductorCerrado }) && Boolean(cargado);
  const hueco = huecoInferior({ pestanas: enPestana, mini: conMini, insetInferior: insets.bottom });
  // La obra del mini y la de los vecinos quedan en caché: al pasar de episodio la imagen ya está.
  usePrecargaObras([cargado?.info.src, srcDeEpisodio(vecino(cola.ids, cola.pos, -1, cola.grabado)?.id), srcDeEpisodio(vecino(cola.ids, cola.pos, 1, cola.grabado)?.id)]);
  const activa = pestanaActiva(path);
  const irAPestana = (href: string) => {
    // Desde la ficha de un libro, su pestaña vuelve a la estantería en vez de apilar otra encima.
    if (href === "/libros" && path.startsWith("/libros/")) router.dismissTo("/libros");
    else router.navigate(href as "/");
  };
  const pestanas: PestanaDef[] = PESTANAS.map((p) => ({ href: p.href, icono: p.icono, etiqueta: t[p.etiqueta] }));

  useEffect(() => {
    if (library.hydrated && !library.settings.bienvenidaHecha && path !== "/bienvenida") router.replace("/bienvenida");
  }, [library.hydrated, library.settings.bienvenidaHecha, path, router]);

  // Al aparecer la sesión se cierra la hoja de cuenta y arranca lo que se quiso escuchar.
  useEffect(() => {
    if (!listoPendiente) return;
    library.setPendiente(null);
    if (path === "/cuenta") router.back();
    // Sin limpieza: vaciar el pendiente repite este efecto, y cancelar aquí el temporizador dejaba el episodio sin arrancar.
    setTimeout(() => {
      library.playEpisode(listoPendiente, { segundo: library.pendienteEn });
      router.navigate("/ahora");
    }, 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listoPendiente]);

  const mini =
    conMini && cargado ? (
      <MiniPlayer
        c={c}
        sobrePestanas={enPestana}
        src={cargado.info.src}
        titulo={cargado.info.titulo}
        subtitulo={[cargado.info.libro, cargado.info.capitulos].filter(Boolean).join(" · ")}
        duracion={cargado.episodio.durationSeconds}
        jugando={library.playing}
        cargando={library.estadoAudio === "cargando"}
        error={library.errorAudio ? textoErrorAudio(library.errorAudio, t) : undefined}
        etiquetaPlay={library.playing ? t.pausar : t.reproducir}
        onToggle={() => {
          if (library.playing) library.toggle();
          else if (!library.sesion) reproducir(cargado.episodio.id);
          else if (library.errorAudio) library.reintentar();
          else library.toggle();
        }}
        haySiguiente={cola.haySiguiente}
        onSiguiente={library.siguiente}
        etiquetaSiguiente={t.siguiente}
        hayAnterior={cola.hayAnterior}
        onAnterior={() => library.anterior({ directo: true })}
        onAbrir={() => router.push("/ahora")}
        onCerrar={library.cerrarReproductor}
        etiquetaCerrar={t.cerrarReproductor}
      />
    ) : null;

  const cabecera = { headerShown: true, title: "", headerBackButtonDisplayMode: "minimal" as const, headerStyle: { backgroundColor: c.bg }, headerTintColor: c.ink, headerShadowVisible: false };

  return (
    <HuecoInferiorContext.Provider value={enPestana ? hueco : null}>
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* La sala es un escenario a pantalla completa con su propio paso a paso: termina encima de lo que flota. */}
      <View style={{ flex: 1, paddingBottom: path === "/sala" ? hueco : 0 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: Platform.OS === "web" ? "none" : "default" }}>
        <Stack.Screen name="descargas" options={cabecera} />
        <Stack.Screen name="notas" options={cabecera} />
        <Stack.Screen name="referencias" options={cabecera} />
        <Stack.Screen name="leer" options={cabecera} />
        <Stack.Screen name="lecturas" options={cabecera} />
        <Stack.Screen name="creditos" options={cabecera} />
        <Stack.Screen name="reto/[id]" options={cabecera} />
        <Stack.Screen name="biblia" options={cabecera} />
        <Stack.Screen name="libros/[slug]" options={cabecera} />
        <Stack.Screen name="libros/[slug]/leer" options={cabecera} />
        <Stack.Screen name="bienvenida" options={{ contentStyle: { backgroundColor: "#0C0B09" }, animation: "fade" }} />
        <Stack.Screen name="entrar" options={{ contentStyle: { backgroundColor: "#0C0B09" } }} />
        <Stack.Screen name="suscripcion" options={{ contentStyle: { backgroundColor: "#100E0C" } }} />
        <Stack.Screen name="eliminar-cuenta" options={{ contentStyle: { backgroundColor: "#0C0B09" } }} />
        <Stack.Screen name="cuenta" options={{ presentation: "modal", contentStyle: { backgroundColor: "#0C0B09" }, animation: Platform.OS === "web" ? "none" : "slide_from_bottom" }} />
        <Stack.Screen name="cola" options={{ presentation: "modal", contentStyle: { backgroundColor: "#0C0B09" }, animation: Platform.OS === "web" ? "none" : "slide_from_bottom" }} />
        {/* Pantalla completa y no hoja: en iOS el gesto nativo de cerrar la hoja cancela los toques de React Native
            (RCTSurfaceTouchHandler cede ante reconocedores externos), y robaba el arrastre de la barra y el scroll de Libros.
            Se cierra con la flecha o deslizando hacia abajo la cabecera. */}
        <Stack.Screen name="ahora" options={{ presentation: "fullScreenModal", gestureEnabled: false, contentStyle: { backgroundColor: "#0C0B09" }, animation: Platform.OS === "web" ? "none" : "slide_from_bottom" }} />
      </Stack>
      </View>
      {enPestana ? (
        // En las pestañas, el mini reproductor y la píldora flotan sobre el contenido.
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          {/* Velo suave: el contenido se intuye detrás y la píldora conserva el contraste. */}
          <LinearGradient pointerEvents="none" colors={["rgba(16,14,12,0)", "rgba(16,14,12,0.86)", "rgba(16,14,12,0.96)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: hueco + 28 }} />
          {mini}
          <TabBar c={c} pestanas={pestanas} actual={activa} onElegir={irAPestana} />
        </View>
      ) : (
        mini
      )}
      {!library.hydrated ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg }} /> : null}
    </View>
    </HuecoInferiorContext.Provider>
  );
}

export default function Layout() {
  const fuentes: Record<string, number | string> = {};
  if (Platform.OS !== "ios") fuentes.Inter = require("../../assets/fonts/inter/InterVariable.ttf") as number;
  if (fuenteGazpacho) fuentes.Gazpacho = fuenteGazpacho;
  const [listas] = useFonts(fuentes);
  if (!listas) return null;
  return (
    <MobileProvider>
      <AuthEnlace />
      <EscuchaCompras />
      <Shell />
    </MobileProvider>
  );
}

function AuthEnlace() {
  useAuthEnlace();
  return null;
}
