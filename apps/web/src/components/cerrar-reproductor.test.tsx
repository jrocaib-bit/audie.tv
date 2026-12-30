/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, localIsoDate, parseProgress, type AppCatalog, type Episode } from "@audite/domain";

const ruta = vi.hoisted(() => ({ actual: "/escuchar", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => ruta.actual,
  useRouter: () => ({ push: ruta.push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-web", () => ({ supabaseWeb: () => null }));

import { LibraryProvider, useLibrary } from "./library";
import { AppFrame, MiniPlayer, VeloCromo } from "./site-chrome";

function episodio(id: string, titulo: string): Episode {
  return {
    id,
    locale: "es",
    bookId: "gn",
    number: 1,
    title: titulo,
    tituloCorto: { es: titulo, en: titulo },
    scriptureRangeLabel: "Génesis 1",
    status: "playable",
    durationSeconds: 600,
    segments: [{ id: `${id}-a`, publicPath: `/api/audio/${id}`, kitPath: "", sha256: "", startSeconds: 0, durationSeconds: 600, bytes: 1 }],
    summary: { es: "", en: "" },
  };
}
const catalog = {
  actualizado: "2026-12-30", books: [], episodes: [episodio("gn-01", "Uno"), episodio("gn-02", "Dos")], pendientes: [], artworks: [], cues: [], captions: [], locales: [],
  outlineNote: { es: "", en: "" }, fuenteTexto: { es: null, en: null }, rangos: [],
} as unknown as AppCatalog;

/** Audio de mentira: guarda por elemento lo que jsdom no implementa. */
type Estado = { src: string; tiempo: number; listo: number; pausado: boolean };
const estados = new WeakMap<Element, Estado>();
const de = (el: Element): Estado => {
  if (!estados.has(el)) estados.set(el, { src: "", tiempo: 0, listo: 0, pausado: true });
  return estados.get(el)!;
};
const audios = () => [...document.querySelectorAll("audio")];
const principal = () => audios()[0];
const suena = () => audios().some((el) => !de(el).pausado);
let arrancar: () => Promise<void>;

const sesion = { metadata: null as unknown, playbackState: "none", setPositionState: vi.fn(), manejadores: new Map<string, unknown>(), setActionHandler(a: string, f: unknown) { this.manejadores.set(a, f); } };
let respuestas: Array<{ url: string; responder: (estado?: number) => void }> = [];
let automatico = true;

let lib: ReturnType<typeof useLibrary>;
function Sonda() {
  // eslint-disable-next-line react-hooks/globals -- la prueba usa las acciones del proveedor como lo hacen las páginas
  lib = useLibrary();
  return null;
}
const arbol = () => (
  <LibraryProvider catalog={catalog}>
    <Sonda />
    <AppFrame><main className="app-clear">Página</main></AppFrame>
    <VeloCromo />
    <MiniPlayer />
  </LibraryProvider>
);

const asentar = () => act(async () => { await vi.advanceTimersByTimeAsync(20); });
async function cargarMetadatos() {
  const el = principal();
  de(el).listo = 4;
  await act(async () => {
    el.dispatchEvent(new Event("loadedmetadata"));
    el.dispatchEvent(new Event("canplay"));
    await vi.advanceTimersByTimeAsync(20);
  });
}
async function reproducir(id: string) {
  act(() => lib.playEpisode(id));
  await asentar();
  await cargarMetadatos();
}
async function avanzarHasta(segundo: number) {
  de(principal()).tiempo = segundo;
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
}
const cerrar = () => fireEvent.click(screen.getByRole("button", { name: "Cerrar reproductor" }));
const barra = () => screen.queryByRole("button", { name: "Cerrar reproductor" });
const guardado = (id: string) => parseProgress(JSON.parse(localStorage.getItem(STORAGE_KEYS.progress) ?? "null")).episodes[id]?.positionSeconds;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  localStorage.clear();
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ version: 1, revision: 2, episodes: {}, listenedOn: [localIsoDate(new Date())] }));
  ruta.actual = "/escuchar";
  ruta.push.mockClear();
  respuestas = [];
  automatico = true;
  arrancar = async () => {};
  sesion.manejadores.clear();
  sesion.setPositionState.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("MediaMetadata", class { constructor(datos: object) { Object.assign(this, datos); } });
  Object.defineProperty(navigator, "mediaSession", { configurable: true, value: sesion });
  vi.stubGlobal("fetch", (url: string) => new Promise((resolver) => {
    const responder = (estado = 200) => resolver({ ok: estado === 200, status: estado, json: async () => ({ url: `https://audio.test${url}`, expira: Date.now() + 60_000 }) });
    respuestas.push({ url, responder });
    if (automatico) responder();
  }));
  const proto = HTMLMediaElement.prototype;
  vi.spyOn(proto, "readyState", "get").mockImplementation(function (this: Element) { return de(this).listo; });
  vi.spyOn(proto, "currentTime", "get").mockImplementation(function (this: Element) { return de(this).tiempo; });
  vi.spyOn(proto, "currentTime", "set").mockImplementation(function (this: Element, v: number) { de(this).tiempo = v; });
  vi.spyOn(proto, "src", "set").mockImplementation(function (this: Element, v: string) { this.setAttribute("src", v); Object.assign(de(this), { src: v, tiempo: 0, listo: 0, pausado: true }); });
  vi.spyOn(proto, "load").mockImplementation(function (this: Element) { Object.assign(de(this), { src: this.getAttribute("src") ?? "", tiempo: 0, listo: 0, pausado: true }); });
  vi.spyOn(proto, "pause").mockImplementation(function (this: Element) { de(this).pausado = true; });
  vi.spyOn(proto, "play").mockImplementation(function (this: Element) { de(this).pausado = false; return arrancar(); });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cerrar el reproductor", () => {
  it("mientras suena: para el audio, quita la barra y su hueco, y guarda la posición", async () => {
    const { container } = render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(125);
    expect(suena()).toBe(true);
    expect(container.querySelector("[data-reproductor-cerrado]")).toBeNull();
    expect(container.querySelector(".h-52")).not.toBeNull();

    cerrar();
    expect(suena()).toBe(false);
    expect(principal().hasAttribute("src")).toBe(false);
    expect(barra()).toBeNull();
    expect(container.querySelector("[data-reproductor-cerrado] .app-clear")).not.toBeNull();
    expect(container.querySelector(".h-52")).toBeNull();
    expect(guardado("gn-01")).toBe(125);
    const css = readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8");
    expect(css).toMatch(/\[data-reproductor-cerrado\] \.app-clear \{\s*padding-bottom: calc\(8\.5rem/);
  });

  it("limpia los controles multimedia del sistema", async () => {
    render(arbol());
    await reproducir("gn-01");
    expect(sesion.playbackState).toBe("playing");
    expect(sesion.manejadores.get("play")).toBeTypeOf("function");
    sesion.setPositionState.mockClear();
    cerrar();
    expect(sesion.metadata).toBeNull();
    expect(sesion.playbackState).toBe("none");
    expect([...sesion.manejadores.values()]).toEqual([null, null, null, null]);
    expect(sesion.setPositionState).toHaveBeenLastCalledWith();
  });

  it("en pausa: conserva la posición y el mismo episodio continúa desde ahí", async () => {
    render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(200);
    fireEvent.click(screen.getByRole("button", { name: "Pausa" }));
    cerrar();
    expect(guardado("gn-01")).toBe(200);

    await reproducir("gn-01");
    expect(barra()).not.toBeNull();
    expect(lib.player).toMatchObject({ episodeId: "gn-01", status: "playing", globalTime: 200 });
    expect(de(principal()).tiempo).toBe(200);
    expect(suena()).toBe(true);
  });

  it("otro episodio devuelve la barra y no toca la posición del primero", async () => {
    render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(90);
    cerrar();
    await reproducir("gn-02");
    expect(barra()).not.toBeNull();
    expect(screen.getByText("Dos")).not.toBeNull();
    await avanzarHasta(30);
    await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
    expect(guardado("gn-01")).toBe(90);
    expect(guardado("gn-02")).toBe(30);
  });

  it("mientras carga: la dirección que llega tarde no reproduce, no muestra la barra ni cambia el estado", async () => {
    automatico = false;
    render(arbol());
    act(() => lib.playEpisode("gn-01"));
    await asentar();
    expect(respuestas).toHaveLength(1);
    cerrar();
    respuestas[0].responder();
    await asentar();
    await cargarMetadatos();
    expect(suena()).toBe(false);
    expect(principal().hasAttribute("src")).toBe(false);
    expect(barra()).toBeNull();
    expect(lib.player.status).toBe("idle");
  });

  it("un 401 que llega después del cierre no lleva a la página de acceso", async () => {
    // jsdom avisa por consola cuando alguien intenta navegar.
    const navega = vi.spyOn(console, "error").mockImplementation(() => {});
    automatico = false;
    render(arbol());
    act(() => lib.playEpisode("gn-01"));
    await asentar();
    cerrar();
    respuestas[0].responder(401);
    await asentar();
    expect(navega).not.toHaveBeenCalled();

    act(() => lib.playEpisode("gn-01"));
    await asentar();
    respuestas[1].responder(401);
    await asentar();
    expect(String(navega.mock.calls[0]?.[0])).toContain("navigation");
  });

  it("si el audio aún no puede sonar, el canplay tardío no lo inicia", async () => {
    render(arbol());
    act(() => lib.playEpisode("gn-01"));
    await asentar();
    expect(lib.player.status).toBe("paused");
    cerrar();
    await cargarMetadatos();
    expect(suena()).toBe(false);
    expect(barra()).toBeNull();
  });

  it("un play() interrumpido por el cierre no deja un error", async () => {
    let rechazar: (error: Error) => void = () => {};
    arrancar = () => new Promise((_, no) => { rechazar = no; });
    render(arbol());
    await reproducir("gn-01");
    cerrar();
    await act(async () => { rechazar(new DOMException("interrumpido", "AbortError")); await vi.advanceTimersByTimeAsync(20); });
    expect(lib.player).toMatchObject({ status: "idle", error: null });
    expect(barra()).toBeNull();
  });

  it("los eventos tardíos y el guardado periódico no pisan la posición", async () => {
    render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(310);
    const el = principal();
    cerrar();
    act(() => { fireEvent.ended(el); fireEvent.error(el); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(guardado("gn-01")).toBe(310);
    expect(lib.player.status).toBe("idle");
    expect(barra()).toBeNull();
  });

  it("al renovar una dirección caducada, cerrar guarda el segundo real y no 0", async () => {
    render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(240);
    fireEvent.error(principal());
    await asentar();
    expect(de(principal())).toMatchObject({ tiempo: 0, listo: 0 });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    cerrar();
    await cargarMetadatos();
    expect(guardado("gn-01")).toBe(240);
    expect(suena()).toBe(false);
  });

  it("una renovación que responde después del cierre no vuelve a cargar el audio", async () => {
    render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(240);
    automatico = false;
    respuestas = [];
    fireEvent.error(principal());
    await asentar();
    expect(respuestas).toHaveLength(1);
    cerrar();
    respuestas[0].responder();
    await asentar();
    expect(principal().hasAttribute("src")).toBe(false);
  });

  it("cerrar durante la precarga del siguiente no mezcla las posiciones", async () => {
    render(arbol());
    await reproducir("gn-02");
    await avanzarHasta(400);
    await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
    expect(guardado("gn-02")).toBe(400);
    automatico = false;
    respuestas = [];
    act(() => lib.playEpisode("gn-01"));
    await asentar();
    respuestas[0].responder();
    await asentar();
    expect(respuestas).toHaveLength(2);
    de(principal()).listo = 4;
    await avanzarHasta(3);
    cerrar();
    respuestas[1].responder();
    await asentar();
    expect(guardado("gn-02")).toBe(400);
    expect(barra()).toBeNull();
    expect(audios().some((el) => el.hasAttribute("src"))).toBe(false);
  });

  it("sigue cerrada al navegar y la barra espaciadora ya no reanuda nada", async () => {
    const { rerender } = render(arbol());
    await reproducir("gn-01");
    cerrar();
    for (const destino of ["/biblioteca", "/ahora", "/es", "/escuchar"]) {
      ruta.actual = destino;
      rerender(arbol());
      expect(barra()).toBeNull();
    }
    fireEvent.keyDown(document.body, { key: " " });
    await asentar();
    expect(suena()).toBe(false);
  });

  it("al recargar, la posición guardada sigue ahí y nada suena solo", async () => {
    const { unmount } = render(arbol());
    await reproducir("gn-01");
    await avanzarHasta(75);
    cerrar();
    unmount();
    render(arbol());
    await asentar();
    expect(suena()).toBe(false);
    await reproducir("gn-01");
    expect(lib.player.globalTime).toBe(75);
  });
});

describe("el botón de cerrar", () => {
  it("es el último de la barra, mide 44 px, no va dentro del enlace y tiene nombre en los dos idiomas", async () => {
    render(arbol());
    await reproducir("gn-01");
    const boton = barra()!;
    expect(boton.parentElement!.lastElementChild).toBe(boton);
    expect(boton.closest("a")).toBeNull();
    expect(boton.className).toMatch(/\bsize-11\b/);
    expect(boton.className).toMatch(/\bshrink-0\b/);
    act(() => lib.updateSettings({ uiLocale: "en" }));
    expect(screen.getByRole("button", { name: "Close player" })).toBe(boton);
  });

  it("no abre el reproductor completo, ni al deslizar desde la X", async () => {
    render(arbol());
    await reproducir("gn-01");
    const boton = barra()!;
    // jsdom no tiene PointerEvent: un MouseEvent con ese nombre lleva las coordenadas.
    act(() => {
      boton.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientY: 500 }));
      boton.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientY: 400 }));
    });
    fireEvent.click(boton);
    expect(ruta.push).not.toHaveBeenCalled();
  });

  it("la barra espaciadora sobre la X llega al botón y no al atajo de pausa", async () => {
    render(arbol());
    await reproducir("gn-01");
    // fireEvent devuelve false si alguien anuló la tecla, y entonces el navegador no haría clic.
    expect(fireEvent.keyDown(barra()!, { key: " " })).toBe(true);
    expect(lib.player.status).toBe("playing");
    expect(fireEvent.keyDown(document.body, { key: " " })).toBe(false);
  });
});
