// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Estado = { currentIndex: number; trackCount: number; currentTime: number; duration: number; playing: boolean; didJustFinish: boolean };

const sim = vi.hoisted(() => ({
  almacen: new Map<string, string>(),
  llamadas: [] as string[],
  pistas: 0,
  indice: 0,
  cambiarApp: (() => undefined) as (estado: string) => void,
  bloqueo: false,
  estado: {} as Estado,
  emitir: (() => undefined) as (parche: Partial<Estado>) => void,
  resolver: null as null | ((id: string) => Promise<unknown>),
}));

// Lo justo de React Native sobre el DOM: react-native-web carga otra copia de React.
vi.mock("react-native", async () => {
  const { createElement: crear } = await import("react");
  type P = { children?: React.ReactNode; style?: React.CSSProperties; onPress?: () => void; accessibilityLabel?: string; accessibilityRole?: string };
  const Caja = ({ children }: P) => crear("div", null, children);
  const Pressable = ({ children, style, onPress, accessibilityLabel, accessibilityRole }: P) =>
    crear("div", { role: accessibilityRole, "aria-label": accessibilityLabel, style, onClick: onPress }, children);
  class Value { setValue() {} interpolate() { return 0; } }
  return {
    View: Caja, Text: Caja, Pressable, ActivityIndicator: Caja,
    Animated: { View: Caja, Value, spring: () => ({ start: () => undefined }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: "web" },
    AppState: { addEventListener: (_: string, aviso: (estado: string) => void) => { sim.cambiarApp = aviso; return { remove: () => undefined }; } },
  };
});
vi.mock("react-native-svg", async () => {
  const { createElement: crear } = await import("react");
  const nada = () => crear("i");
  return { default: nada, Circle: nada, Path: nada, Rect: nada, Text: nada };
});
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
vi.mock("./ui/ObraMarco", () => ({ ObraMarco: () => null }));
vi.mock("./theme", () => ({ fonts: {}, dark: { ink: "#F4ECE2", muted: "#B7AB9C", bg: "#100E0C" } }));
vi.mock("expo-localization", () => ({ getLocales: () => [{ languageTag: "es-ES" }] }));
vi.mock("./descargas", () => ({ leerDescargas: async () => [] }));
vi.mock("./entorno", () => ({ baseDeContenido: () => "https://ejemplo.test", uriDeObra: (s: string) => s }));
vi.mock("./auth", () => ({
  tokenAcceso: async () => "t",
  supabaseApp: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u", email: null } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  }),
}));
vi.mock("./audio-url", async (original) => ({
  ...(await original<typeof import("./audio-url")>()),
  resolverAudio: (id: string) => (sim.resolver ? sim.resolver(id) : Promise.resolve({ ok: true, url: `https://ejemplo.test/${id}`, expira: Date.now() + 3_600_000 })),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => sim.almacen.get(k) ?? null,
    setItem: async (k: string, v: string) => void sim.almacen.set(k, v),
    removeItem: async (k: string) => void sim.almacen.delete(k),
  },
}));
vi.mock("expo-audio", async () => {
  const { useState } = await import("react");
  const anotar = (nombre: string) => void sim.llamadas.push(nombre);
  const lista = {
    playbackRate: 1,
    play: () => anotar("play"),
    pause: () => anotar("pause"),
    clear: () => { anotar("clear"); sim.pistas = 0; sim.indice = 0; },
    add: () => { anotar("add"); sim.pistas += 1; },
    skipTo: (i: number) => { sim.indice = i; },
    next: () => anotar("next"),
    previous: () => anotar("previous"),
    seekTo: async (s: number) => anotar(`seekTo:${s}`),
    setActiveForLockScreen: (activo: boolean) => { sim.bloqueo = activo; },
    clearLockScreenControls: () => { sim.bloqueo = false; },
  };
  return {
    setAudioModeAsync: async () => undefined,
    useAudioPlaylist: () => lista,
    useAudioPlaylistStatus: () => {
      const [estado, setEstado] = useState(sim.estado);
      sim.emitir = (parche) => { sim.estado = { ...sim.estado, ...parche }; setEstado(sim.estado); };
      return estado;
    },
  };
});

import { STORAGE_KEYS } from "@audite/domain";
import { catalog, MobileProvider, useMobileLibrary } from "./state";
import { tx } from "./textos";
import { debeMostrarMini } from "./ui/mini";
import { MiniPlayer } from "./ui/MiniPlayer";
import { dark } from "./theme";

const UNO = catalog.episodes[0]!.id;
const DOS = catalog.episodes[1]!.id;
let app: { current: ReturnType<typeof useMobileLibrary> };

const asentar = (ms = 400) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const emitir = (parche: Partial<Estado>) => act(async () => sim.emitir(parche));
const posicion = (id: string) => (JSON.parse(sim.almacen.get(STORAGE_KEYS.progress) ?? "{}") as { episodes?: Record<string, { positionSeconds: number }> }).episodes?.[id]?.positionSeconds;
const barra = () => debeMostrarMini({ path: "/", cargado: Boolean(app.current.currentEpisode), cerrado: app.current.reproductorCerrado });
const guardarPosicion = (id: string, positionSeconds: number) =>
  sim.almacen.set(STORAGE_KEYS.progress, JSON.stringify({ version: 1, listenedOn: [], episodes: { [id]: { positionSeconds, updatedAt: "2026-12-01T00:00:00.000Z", completed: false } } }));
async function abrirApp() {
  app = renderHook(() => useMobileLibrary(), { wrapper: MobileProvider }).result;
  await asentar();
}
async function escuchar(id: string, segundo: number) {
  await act(async () => app.current.playEpisode(id));
  await asentar();
  await emitir({ playing: true, trackCount: sim.pistas, currentIndex: sim.indice, currentTime: segundo });
  await asentar(3000);
}
const cerrar = async () => {
  sim.llamadas.length = 0;
  await act(async () => app.current.cerrarReproductor());
};

beforeEach(() => {
  vi.useFakeTimers();
  sim.almacen.clear();
  sim.llamadas.length = 0;
  sim.pistas = 0;
  sim.indice = 0;
  sim.bloqueo = false;
  sim.resolver = null;
  sim.estado = { currentIndex: 0, trackCount: 0, currentTime: 0, duration: 0, playing: false, didJustFinish: false };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("cerrar el reproductor", () => {
  it("mientras suena: detiene el audio, quita los controles del sistema, oculta la barra y guarda el punto exacto", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await emitir({ currentTime: 43.5 });
    expect(barra()).toBe(true);
    expect(sim.bloqueo).toBe(true);
    await cerrar();
    expect(sim.llamadas).toEqual(["pause", "clear"]);
    expect(sim.bloqueo).toBe(false);
    expect(barra()).toBe(false);
    expect(app.current.playing).toBe(false);
    expect(app.current.tiempoActual()).toBe(43.5);
    expect(posicion(UNO)).toBe(43.5);
  });

  it("los avisos tardíos del reproductor no pisan la posición ni devuelven los controles", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await cerrar();
    await emitir({ currentTime: 0, playing: true });
    await emitir({ currentTime: 0, playing: false, trackCount: 0, didJustFinish: true });
    // Volver a primer plano reafirma la sesión de audio.
    await act(async () => sim.cambiarApp("active"));
    await asentar(20_000);
    expect(posicion(UNO)).toBe(42);
    expect(sim.bloqueo).toBe(false);
    expect(sim.llamadas).not.toContain("play");
    expect(app.current.estadoAudio).toBe("inactivo");
    expect(barra()).toBe(false);
  });

  it("en pausa conserva la posición", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await emitir({ playing: false });
    await cerrar();
    expect(posicion(UNO)).toBe(42);
    expect(barra()).toBe(false);
  });

  it("mientras se pide la URL: la carga que termina después no arranca el audio ni muestra la barra", async () => {
    guardarPosicion(UNO, 90);
    await abrirApp();
    let terminar: (r: unknown) => void = () => undefined;
    sim.resolver = () => new Promise((res) => { terminar = res; });
    await act(async () => app.current.playEpisode(UNO));
    await asentar();
    expect(app.current.estadoAudio).toBe("cargando");
    await cerrar();
    sim.llamadas.length = 0;
    terminar({ ok: true, url: "https://ejemplo.test/tarde", expira: Date.now() + 3_600_000 });
    await asentar(20_000);
    expect(sim.llamadas).toEqual([]);
    expect(sim.bloqueo).toBe(false);
    expect(app.current.estadoAudio).toBe("inactivo");
    expect(barra()).toBe(false);
    expect(posicion(UNO)).toBe(90);
  });

  it("con el audio cargado que aún no suena, una espera larga no cambia la posición guardada por 0", async () => {
    guardarPosicion(UNO, 90);
    await abrirApp();
    await act(async () => app.current.playEpisode(UNO));
    await asentar(4000);
    await emitir({ trackCount: sim.pistas, currentTime: 0 });
    await cerrar();
    expect(posicion(UNO)).toBe(90);
  });

  it("al volver a reproducir el mismo episodio reaparece la barra y sigue desde su posición", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await cerrar();
    await emitir({ playing: false, currentTime: 0, trackCount: 0 });
    await act(async () => app.current.playEpisode(UNO));
    await asentar();
    expect(barra()).toBe(true);
    expect(sim.llamadas).toContain("seekTo:42");
    expect(sim.llamadas).toContain("play");
    expect(sim.bloqueo).toBe(true);
  });

  it("al reproducir otro distinto reaparece la barra con ese y se conserva la posición del primero", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await cerrar();
    await emitir({ playing: false, currentTime: 0, trackCount: 0 });
    await escuchar(DOS, 7);
    expect(barra()).toBe(true);
    expect(app.current.currentEpisode?.id).toBe(DOS);
    expect(posicion(UNO)).toBe(42);
  });

  it("al abrir de nuevo la app sigue cerrada hasta reproducir algo", async () => {
    await abrirApp();
    await escuchar(UNO, 42);
    await cerrar();
    cleanup();
    sim.estado = { ...sim.estado, playing: false, currentTime: 0, trackCount: 0 };
    await abrirApp();
    expect(app.current.currentEpisode?.id).toBe(UNO);
    expect(barra()).toBe(false);
    await act(async () => app.current.toggle());
    await asentar();
    expect(barra()).toBe(true);
    cleanup();
    await abrirApp();
    expect(barra()).toBe(true);
  });

  it("olvida el episodio que esperaba a tener cuenta", async () => {
    await abrirApp();
    await act(async () => app.current.setPendiente(UNO));
    await cerrar();
    expect(app.current.pendiente).toBeNull();
  });
});

describe("botón de cerrar de la barra", () => {
  it("es un botón aparte de 44 puntos que cierra sin abrir el reproductor", () => {
    const onAbrir = vi.fn();
    const onCerrar = vi.fn();
    render(createElement(MiniPlayer, { c: dark, src: "", titulo: "Un título muy largo que no cabe en una pantalla estrecha", subtitulo: "Génesis", duracion: 100, jugando: true, etiquetaPlay: "Pausar", onToggle: vi.fn(), onSiguiente: vi.fn(), haySiguiente: true, etiquetaSiguiente: "Siguiente", onAbrir, onCerrar, etiquetaCerrar: tx("es").cerrarReproductor }));
    const boton = screen.getByRole("button", { name: "Cerrar reproductor" });
    expect(boton.parentElement?.closest('[role="button"]')).toBeNull();
    expect(boton.style.width).toBe("44px");
    expect(boton.style.height).toBe("44px");
    fireEvent.click(boton);
    expect(onCerrar).toHaveBeenCalledTimes(1);
    expect(onAbrir).not.toHaveBeenCalled();
  });

  it("tiene etiqueta en los dos idiomas", () => {
    expect(tx("es").cerrarReproductor).toBe("Cerrar reproductor");
    expect(tx("en").cerrarReproductor).toBe("Close player");
  });
});
