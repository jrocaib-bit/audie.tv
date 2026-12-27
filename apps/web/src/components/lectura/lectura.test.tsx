/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { destinoTrasEntrar, type LecturasDelDia, type VersiculoLectura } from "@audite/domain";

const estado = vi.hoisted(() => ({ busqueda: "", avisar: new Set<() => void>(), player: { episodeId: null as string | null, status: "idle", globalTime: 0 }, toggle: vi.fn(), playEpisode: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const { notFound, redirect } = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    notFound,
    redirect,
    usePathname: () => "/es/lecturas",
    useRouter: () => ({ push: estado.push }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore((f) => (estado.avisar.add(f), () => estado.avisar.delete(f)), () => estado.busqueda, () => estado.busqueda)),
  };
});
vi.mock("@/components/library", () => ({ useLibrary: () => ({ player: estado.player, toggle: estado.toggle, playEpisode: estado.playEpisode, settings: { uiLocale: "es" }, catalog: { episodes: [{ id: "gn-01", tituloCorto: { es: "En el principio", en: "In the beginning" } }, { id: "mc-02" }, { id: "lc-02" }, { id: "ex-01" }] } }) }));

import Biblia from "@/app/[lang]/biblia/page";
import Portada from "@/app/[lang]/page";
import PaginaLecturas from "@/app/[lang]/lecturas/page";
import PaginaCapitulo from "@/app/[lang]/biblia/leer/page";
import PaginaLeer from "@/app/leer/page";
import { GET as capituloGET } from "@/app/api/biblia/[libro]/[capitulo]/route";
import { GET as lecturasGET } from "@/app/api/lecturas/route";
import { evangelioDeHoy } from "@/lib/lecturas/hoy";
import { LectorCapitulo } from "./lector-capitulo";
import { SelectorIdioma, rutaEnIdioma } from "@/components/selector-idioma";
import { LecturasDia } from "./lecturas-dia";
import { Versiculos } from "./piezas";

const RANGO = { desde: "2026-12-27", hasta: "2027-12-31" };
const HOY = "2027-01-27";
let caida = false;

function ir(busqueda: string) {
  estado.busqueda = busqueda;
  estado.avisar.forEach((f) => f());
}

beforeEach(() => {
  caida = false;
  estado.busqueda = "";
  for (const f of [estado.toggle, estado.playEpisode, estado.push]) f.mockClear();
  estado.player = { episodeId: null, status: "idle", globalTime: 0 };
  localStorage.clear();
  vi.stubEnv("TEXTO_BIBLICO_ACTIVO", "1");
  vi.stubEnv("AUDIO_ACCESO", "suscripcion");
  vi.stubEnv("AUDIO_GRATIS", "");
  vi.stubGlobal("scrollTo", vi.fn());
  // La API real, sin red: la misma ruta que sirve el navegador.
  vi.stubGlobal("fetch", vi.fn(async (ruta: string, opciones: RequestInit) => {
    if (caida) throw new Error("sin red");
    const peticion = new Request(`http://audite.test${ruta}`, { headers: opciones.headers });
    const capitulo = /^\/api\/biblia\/([^/]+)\/(\d+)/.exec(ruta);
    return capitulo ? capituloGET(peticion, { params: Promise.resolve({ libro: capitulo[1]!, capitulo: capitulo[2]! }) }) : lecturasGET(peticion);
  }));
  vi.spyOn(window.history, "pushState").mockImplementation((_dato, _titulo, url) => ir(String(url).slice(1)));
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mock = (tipo: "premium" | "gratis" | null) => window.history.replaceState(null, "", tipo ? `/?mock=${tipo}` : "/");
const abrirDia = async (fecha: string, lang: "es" | "en" = "es") => {
  ir(`fecha=${fecha}`);
  const vista = render(<LecturasDia lang={lang} hoy={HOY} rango={RANGO} />);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  return vista;
};
const violaciones = async (nodo: Element) => (await axe.run(nodo, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`);

describe("lecturas del día", () => {
  it("con membresía se leen las lecturas, con sus versículos, la fuente y el enlace al episodio", async () => {
    mock("premium");
    const { container } = await abrirDia(HOY);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Miércoles de la semana III del tiempo ordinario");
    expect(screen.getByText("Verde")).toBeTruthy();
    const evangelio = container.querySelector<HTMLElement>('[data-lectura="evangelio"]')!;
    expect(within(evangelio).getByRole("heading").textContent).toBe("EvangelioMc 4,1-20");
    expect(evangelio.querySelectorAll(".lectura-versiculo")).toHaveLength(20);
    expect(within(evangelio).getByRole("link").getAttribute("href")).toBe("/ahora?e=mc-02");
    // El aviso va una vez, después de la última lectura.
    expect(container.querySelector("[data-lectura]:last-of-type")!.compareDocumentPosition(screen.getByTestId("aviso-fuente")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("aviso-fuente").textContent).toBe("Texto: Torres Amat (dominio público). Puede no coincidir palabra por palabra con el audio");
    expect(container.querySelector('.lectura-versiculo[aria-current="true"]')).toBeNull();
    expect(await violaciones(container)).toEqual([]);
  }, 20000);

  it("sin sesión se ven las citas y un aviso para leerlas con una cuenta gratis, que vuelve a la misma lectura", async () => {
    mock(null);
    const { container } = await abrirDia(HOY);
    const aviso = container.querySelectorAll<HTMLElement>("[data-bloqueo]");
    expect(aviso).toHaveLength(1);
    expect(aviso[0]!.dataset.bloqueo).toBe("sin-sesion");
    expect(aviso[0]!.textContent).toContain("Con una cuenta gratis lees las lecturas de la misa de cada día. No hace falta suscripción.");
    expect(aviso[0]!.textContent).not.toMatch(/Premium|7 días/);
    const next = (enlace: Element) => new URL(enlace.getAttribute("href")!, "https://audite.tv").searchParams.get("next");
    expect(next(screen.getByRole("link", { name: "Crear cuenta gratis o entrar" }))).toBe(`/es/lecturas?fecha=${HOY}&misa=dia`);
    expect(next(screen.getByRole("link", { name: "Crea tu cuenta gratis o entra para leerla: Mc 4,1-20" }))).toBe(`/es/lecturas?fecha=${HOY}&misa=dia&lectura=3`);
    expect(await violaciones(container)).toEqual([]);
    expect(screen.getByText("Mc 4,1-20")).toBeTruthy();
    expect(container.querySelector(".lectura-versiculo")).toBeNull();
    expect(screen.queryByTestId("aviso-fuente")).toBeNull();
    // Sin acceso, escuchar lleva a la ficha pública.
    expect(within(container.querySelector<HTMLElement>('[data-lectura="evangelio"]')!).getByRole("link", { name: /^Escuchar/ }).getAttribute("href")).toBe("/es/oir/mc-02");
  });

  it("con una cuenta gratuita se lee todo, sin avisos, y el botón de escuchar dice que es Premium", async () => {
    mock("gratis");
    vi.stubEnv("AUDIO_GRATIS", "heb-04");
    const { container } = await abrirDia(HOY);
    expect(container.querySelector("[data-bloqueo], [data-estado]")).toBeNull();
    expect(container.querySelectorAll("[data-lectura] .lectura-cuerpo")).toHaveLength(3);
    const escuchar = container.querySelector('[data-lectura="evangelio"] a')!;
    expect(escuchar.textContent).toBe("Escuchar el episodio · Premium");
    expect(escuchar.getAttribute("href")).toMatch(/^\/es\/oir\/mc-02/);
    cleanup();
    // Control: con suscripción o con un episodio gratuito no lo dice y va al reproductor.
    vi.stubEnv("AUDIO_GRATIS", "mc-02");
    const gratis = (await abrirDia(HOY)).container.querySelector('[data-lectura="evangelio"] a')!;
    expect([gratis.textContent, gratis.getAttribute("href")]).toEqual(["Escuchar el episodio", "/ahora?e=mc-02"]);
  });

  it("si no se puede comprobar la cuenta, deja reintentar y no pide registrarse", async () => {
    mock("gratis");
    vi.stubGlobal("fetch", vi.fn(async (ruta: string) => {
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
      return lecturasGET(new Request(`http://audite.test${ruta}`, { headers: { authorization: "Bearer x" } }));
    }));
    const { container } = await abrirDia(HOY);
    expect(container.querySelector("[data-bloqueo]")!.textContent).toBe("No hemos podido comprobar tu cuenta.Reintentar");
    expect(container.querySelector('a[href*="/entrar"], .lectura-versiculo')).toBeNull();
  });

  it("al volver de entrar abre la misa, la lectura y la opción en las que se estaba, y otro día empieza de cero", async () => {
    // Sin sesión: vigilia de Pentecostés, segunda opción de la primera lectura.
    await abrirDia("2027-05-15");
    fireEvent.click(within(screen.getByRole("group", { name: "Misas de este día" })).getByRole("button", { name: /vigilia/i }));
    const primera = document.querySelector<HTMLElement>('[data-lectura="primera"]')!;
    fireEvent.click(within(within(primera).getByRole("group")).getAllByRole("button")[1]!);
    const cita = within(primera).getByRole("heading").textContent;
    const enlace = within(primera).getByRole("link", { name: /^Crea tu cuenta gratis/ });
    const vuelta = destinoTrasEntrar(new URL(enlace.getAttribute("href")!, "https://audite.tv").searchParams.get("next"));
    expect(vuelta).toBe("/es/lecturas?fecha=2027-05-15&misa=vigilia&lectura=1&opcion=2");
    cleanup();
    mock("gratis");
    ir(vuelta.split("?")[1]!);
    render(<LecturasDia lang="es" hoy={HOY} rango={RANGO} />);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(within(screen.getByRole("group", { name: "Misas de este día" })).getByRole("button", { name: /vigilia/i }).getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement?.textContent).toBe(cita);
    expect(document.querySelector('[data-lectura="primera"] .lectura-versiculo')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
    expect(estado.busqueda).toBe("fecha=2027-05-22");
  });

  it("la tira, el calendario y Hoy cambian de día sin salir del rango", async () => {
    await abrirDia("2026-12-27");
    const tira = screen.getByRole("navigation", { name: "Días" });
    // Primer día del rango: siete días que se pueden abrir, cada uno con su día de la semana.
    const dias = within(tira).getAllByRole("button");
    expect(dias.map((dia) => dia.textContent)).toEqual(["dom27", "lun28", "mar29", "mié30", "jue31", "vie1", "sáb2"]);
    expect(dias.some((dia) => dia.hasAttribute("disabled"))).toBe(false);
    expect(screen.getByRole("button", { name: "Semana anterior" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
    expect(estado.busqueda).toBe("fecha=2027-01-03");
    fireEvent.click(screen.getByRole("button", { name: "Calendario" }));
    const mes = screen.getByRole("group", { name: "Calendario" });
    fireEvent.click(within(mes).getByRole("button", { name: "Mes siguiente" }));
    fireEvent.click(within(mes).getByRole("button", { name: "miércoles, 10 de febrero de 2027" }));
    expect(estado.busqueda).toBe("fecha=2027-02-10");
    expect(screen.queryByRole("group", { name: "Calendario" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver a hoy" }));
    expect(estado.busqueda).toBe(`fecha=${HOY}`);
    expect(screen.queryByRole("button", { name: "Volver a hoy" })).toBeNull();
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Miércoles"));
  });

  it("Navidad abre la misa del día y deja elegir las otras y la forma breve", async () => {
    mock("premium");
    const { container } = await abrirDia("2027-12-25");
    const misas = within(screen.getByRole("group", { name: "Misas de este día" }));
    expect(misas.getAllByRole("button").map((b) => b.textContent)).toEqual(["Misa de medianoche", "Misa de la aurora", "Misa del día"]);
    expect(misas.getByRole("button", { name: "Misa del día" }).getAttribute("aria-pressed")).toBe("true");
    const evangelio = () => container.querySelector<HTMLElement>('[data-lectura="evangelio"]')!;
    const largo = evangelio().querySelectorAll(".lectura-versiculo").length;
    // La opción elegida no repite la referencia del título. La otra sí la dice.
    expect(within(evangelio()).getByRole("button", { name: "Lectura principal: Jn 1,1-18" }).textContent).toBe("Lectura principal");
    expect(within(evangelio()).getByRole("button", { name: /^Forma breve/ }).textContent).toBe("Forma breve: Jn 1,1-5.9-14");
    fireEvent.click(within(evangelio()).getByRole("button", { name: "Forma breve: Jn 1,1-5.9-14" }));
    expect(evangelio().querySelectorAll(".lectura-versiculo").length).toBeLessThan(largo);
    expect(evangelio().querySelector('[data-corte="salto"]')).toBeTruthy();
    fireEvent.click(misas.getByRole("button", { name: "Misa de medianoche" }));
    expect(within(evangelio()).getByRole("heading").textContent).toContain("Lc 2,1-14");
  });

  it("la Vigilia Pascual llega a cualquier lectura desde el índice", async () => {
    mock("premium");
    const { container } = await abrirDia("2027-03-27");
    const indice = within(screen.getByRole("navigation", { name: "Lecturas de esta misa" }));
    const rotulos = indice.getAllByRole("button").map((b) => b.textContent);
    expect(rotulos).toHaveLength(17);
    expect(new Set(rotulos).size).toBe(17);
    expect(rotulos).not.toContain("Aclamación");
    fireEvent.click(indice.getByRole("button", { name: "Epístola" }));
    expect(document.activeElement?.textContent).toContain("Rom 6,3-11");
    fireEvent.click(within(container.querySelector<HTMLElement>('[data-lectura="epistola"]')!).getByRole("button", { name: "Siguiente: Salmo 118" }));
    expect(document.activeElement?.textContent).toContain("Salmo 118");
  });

  it("las Témporas se leen enteras y una aclamación que no es de la Biblia no deja una pestaña vacía", async () => {
    mock("premium");
    const { container, unmount } = await abrirDia("2027-10-05");
    const indice = () => within(screen.getByRole("navigation", { name: "Lecturas de esta misa" })).getAllByRole("button").map((b) => b.textContent);
    expect(indice()).toEqual(["1.ª lectura", "Salmo", "2.ª lectura", "Aclamación", "Evangelio"]);
    for (const seccion of container.querySelectorAll("[data-lectura]")) expect(seccion.querySelector(".lectura-versiculo")).toBeTruthy();
    unmount();
    const santiago = await abrirDia("2027-07-25");
    expect(indice()).toEqual(["1.ª lectura", "Salmo", "2.ª lectura", "Evangelio"]);
    expect(santiago.container.querySelector('[data-lectura="aclamacion"]')).toBeNull();
    expect(santiago.container.querySelector("[data-estado]")).toBeNull();
  });

  it("fuera de rango lleva a la fecha más cercana y una fecha imposible abre hoy", async () => {
    const { unmount } = await abrirDia("2028-02-01");
    expect(screen.getByRole("alert").textContent).toContain("Tenemos lecturas del 27 de diciembre de 2026 al 31 de diciembre de 2027.");
    fireEvent.click(screen.getByRole("button", { name: "Ir al 31 de diciembre de 2027" }));
    expect(estado.busqueda).toBe("fecha=2027-12-31");
    unmount();
    const { container } = await abrirDia("2027-02-30");
    expect(container.querySelector(`[data-fecha="${HOY}"]`)).toBeTruthy();
  });

  it("si falla la red se puede reintentar", async () => {
    caida = true;
    await abrirDia(HOY);
    expect(screen.getByRole("alert").textContent).toContain("Las lecturas no han cargado.");
    caida = false;
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toBeTruthy());
  });

  it("en inglés dice que no hay texto antes de pedir una cuenta", async () => {
    const { container } = await abrirDia(HOY, "en");
    expect(screen.getAllByText("There is no text in this language yet.").length).toBeGreaterThan(2);
    expect(container.querySelector("[data-bloqueo]")).toBeNull();
    expect(screen.getByRole("link", { name: "Read in Spanish" }).getAttribute("href")).toBe(`/es/lecturas?fecha=${HOY}`);
  });
});

describe("lector de capítulos", () => {
  it("pasa de un libro a otro y vuelve, y recuerda letra y modo", async () => {
    mock("premium");
    ir("libro=gn&capitulo=50");
    const { container, unmount } = render(<LectorCapitulo lang="es" />);
    await waitFor(() => expect(screen.getByTestId("versiculos")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Letra más grande" }));
    fireEvent.click(screen.getByRole("button", { name: "Modo día" }));
    expect(screen.getByTestId("versiculos").style.fontSize).toBe("21px");
    // El paso está arriba, junto al título, y al final.
    expect(screen.getAllByRole("button", { name: "Capítulo siguiente: Éxodo 1" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Capítulo siguiente: Éxodo 1" })[0]!);
    expect(estado.busqueda).toBe("libro=ex&capitulo=1");
    expect(document.activeElement?.textContent).toBe("Éxodo 1");
    await waitFor(() => expect(screen.getByTestId("versiculos").querySelectorAll(".lectura-versiculo")).toHaveLength(22));
    expect(screen.getAllByRole("button", { name: "Capítulo anterior: Génesis 50" })).toHaveLength(2);
    expect(await violaciones(container)).toEqual([]);
    unmount();
    render(<LectorCapitulo lang="es" />);
    expect(screen.getByRole("main").dataset.modo).toBe("dia");
    await waitFor(() => expect(screen.getByTestId("versiculos").style.fontSize).toBe("21px"));
  }, 20000);

  it("Génesis 1 no tiene anterior, Apocalipsis 22 no tiene siguiente y los selectores cambian de capítulo", async () => {
    mock("premium");
    render(<LectorCapitulo lang="es" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Génesis 1");
    expect(screen.queryByRole("button", { name: /Capítulo anterior/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Libro"), { target: { value: "ap" } });
    fireEvent.change(screen.getByLabelText("Capítulo"), { target: { value: "22" } });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Apocalipsis 22");
    expect(screen.queryByRole("button", { name: /Capítulo siguiente/ })).toBeNull();
    await waitFor(() => expect(screen.getByTestId("versiculos")).toBeTruthy());
  });

  it("sin sesión pide entrar y sin texto da el motivo", async () => {
    ir("libro=ex&capitulo=3");
    render(<LectorCapitulo lang="es" />);
    expect((await screen.findByRole("link", { name: "Entrar" })).getAttribute("href")).toBe("/es/entrar");
    act(() => ir("libro=sal&capitulo=10"));
    expect(await screen.findByText("En esta traducción, el salmo 10 va unido al salmo 9.")).toBeTruthy();
  });

  it("Ester 5 enseña su nota junto al texto y Ester 6 no", async () => {
    mock("premium");
    ir("libro=est&capitulo=5");
    render(<LectorCapitulo lang="es" />);
    expect((await screen.findByTestId("nota-capitulo")).textContent).toContain("Ester 15");
    act(() => ir("libro=est&capitulo=6"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ester 6"));
    await waitFor(() => expect(screen.getByTestId("versiculos")).toBeTruthy());
    expect(screen.queryByTestId("nota-capitulo")).toBeNull();
  });

  it("en inglés, leer en español conserva el libro y el capítulo", async () => {
    mock("premium");
    ir("libro=ex&capitulo=3");
    render(<LectorCapitulo lang="en" />);
    expect((await screen.findByRole("link", { name: "Read in Spanish" })).getAttribute("href")).toBe("/es/biblia/leer?libro=ex&capitulo=3");
  });

  it("la dirección antigua lleva al mismo capítulo dentro de la web", async () => {
    const destino = (busqueda: Record<string, string>) => PaginaLeer({ searchParams: Promise.resolve(busqueda) }).then(() => null, (error: { digest?: string }) => error.digest);
    expect(await destino({ libro: "ex", capitulo: "3", lang: "es" })).toContain(";/es/biblia/leer?libro=ex&capitulo=3;");
    expect(await destino({ libro: "sal", capitulo: "23", lang: "en" })).toContain(";/en/biblia/leer?libro=sal&capitulo=23;");
    expect(await destino({})).toContain(";/es/biblia/leer;");
  });
});

describe("versículo que suena", () => {
  const versiculos: VersiculoLectura[] = [1, 2, 3].map((n) => ({ ref: `Gn 1,${n}`, cap: 1, v: String(n), texto: `Texto ${n}`, episodio: "gn-01", t: n * 10 }));
  it("se resalta solo con tiempos y con ese episodio en marcha", () => {
    const actual = () => document.querySelector('[aria-current="true"]')?.textContent ?? null;
    estado.player = { episodeId: "gn-01", status: "playing", globalTime: 25 };
    const { rerender } = render(<Versiculos versiculos={versiculos} audio={null} lang="es" tamano={1} />);
    expect(actual()).toContain("Texto 2");
    rerender(<Versiculos versiculos={versiculos.map((versiculo) => ({ ...versiculo, t: undefined }))} audio={null} lang="es" tamano={1} />);
    expect(actual()).toBeNull();
    estado.player = { episodeId: "ex-01", status: "playing", globalTime: 25 };
    rerender(<Versiculos versiculos={versiculos} audio={null} lang="es" tamano={2} />);
    expect(actual()).toBeNull();
  });
});

describe("escuchar desde el pasaje", () => {
  it("con tiempos lleva el segundo del primer versículo y sin tiempos no lo inventa", async () => {
    mock("premium");
    const { container, unmount } = await abrirDia("2026-12-27");
    const lucas = JSON.parse(readFileSync("content/texto/torres-amat/es/lc-02.json", "utf8")) as { versiculos: { ref: string; t: number }[] };
    const t = Math.floor(lucas.versiculos.find((item) => item.ref === "2,22")!.t);
    expect(t).toBeGreaterThan(0);
    expect(container.querySelector('[data-lectura="evangelio"] a')?.getAttribute("href")).toBe(`/ahora?e=lc-02&t=${t}`);
    unmount();
    ir("libro=ex&capitulo=3");
    render(<LectorCapitulo lang="es" />);
    await waitFor(() => expect(screen.getByTestId("versiculos")).toBeTruthy());
    expect(screen.getByRole("link", { name: /^Escuchar el episodio/ }).getAttribute("href")).toMatch(/^\/ahora\?e=ex-01&t=[1-9]\d+$/);
    act(() => ir("libro=gn&capitulo=1"));
    await waitFor(() => expect(screen.getByTestId("versiculos").textContent).toContain("En el principio"));
    expect(screen.getByRole("link", { name: /^Escuchar el episodio/ }).getAttribute("href")).toBe("/ahora?e=gn-01");
  }, 20000);
});

describe("control de audio", () => {
  it("sin nada cargado no aparece, y con un episodio lo pausa y lo reanuda", async () => {
    mock("premium");
    const { unmount } = await abrirDia(HOY);
    expect(screen.queryByRole("group", { name: "Audio" })).toBeNull();
    unmount();
    estado.player = { episodeId: "gn-01", status: "playing", globalTime: 25 };
    ir("libro=ex&capitulo=1");
    const vista = render(<LectorCapitulo lang="es" />);
    fireEvent.click(screen.getByRole("button", { name: "Pausar: En el principio" }));
    expect(estado.toggle).toHaveBeenCalledTimes(1);
    for (const status of ["paused", "ended"]) {
      estado.player = { episodeId: "gn-01", status, globalTime: 25 };
      vista.rerender(<LectorCapitulo lang="es" />);
      expect(screen.queryByRole("button", { name: /^Pausar/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Reanudar: En el principio" }));
    }
    expect(estado.toggle).toHaveBeenCalledTimes(3);
    // Tras un fallo se vuelve a cargar.
    estado.player = { episodeId: "gn-01", status: "error", globalTime: 25 };
    vista.rerender(<LectorCapitulo lang="es" />);
    fireEvent.click(screen.getByRole("button", { name: "Reanudar: En el principio" }));
    expect(estado.playEpisode).toHaveBeenCalledWith("gn-01");
    expect(await violaciones(vista.container)).toEqual([]);
    vista.unmount();
    render(<LecturasDia lang="en" hoy={HOY} rango={RANGO} />);
    expect(screen.getByRole("button", { name: "Resume: In the beginning" })).toBeTruthy();
  }, 20000);
});

describe("cambio de idioma", () => {
  it("lleva el capítulo o la fecha al leer, y en el resto de páginas solo la página", () => {
    expect(rutaEnIdioma("en", "/es/biblia/leer", "?libro=ex&capitulo=1")).toBe("/en/biblia/leer?libro=ex&capitulo=1");
    expect(rutaEnIdioma("es", "/en/lecturas", "?fecha=2027-02-10")).toBe("/es/lecturas?fecha=2027-02-10");
    expect(rutaEnIdioma("en", "/es/lecturas", "")).toBe("/en/lecturas");
    expect(rutaEnIdioma("en", "/es", "?utm_source=x")).toBe("/en");
    expect(rutaEnIdioma("en", "/es/biblia", "?q=1")).toBe("/en/biblia");
    expect(rutaEnIdioma("fr", "/es/catalogo/gn-01", "?q=1")).toBe("/fr/catalogo/gn-01");
  });

  it("usa la dirección de ahora, también si cambió con pushState después de pintar el selector", () => {
    vi.mocked(window.history.pushState).mockRestore();
    window.history.replaceState(null, "", "/es/biblia/leer?libro=gn&capitulo=50");
    render(<SelectorIdioma lang="es" />);
    window.history.pushState(null, "", "?libro=ex&capitulo=1");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "en" } });
    expect(estado.push).toHaveBeenCalledWith("/en/biblia/leer?libro=ex&capitulo=1");
  });
});

describe("índice de lecturas que no cabe", () => {
  it("enseña la flecha del lado en el que quedan pestañas y al tocarla mueve la fila", async () => {
    mock("premium");
    const { container } = await abrirDia("2027-03-27");
    const fila = container.querySelector<HTMLElement>(".lectura-fila")!;
    const visibles = () => [...container.querySelectorAll<HTMLElement>(".lectura-mas:not([hidden])")].map((b) => b.dataset.lado);
    expect(visibles()).toEqual([]);
    Object.defineProperties(fila, { clientWidth: { value: 360 }, scrollWidth: { value: 1600 } });
    const en = (x: number) => { Object.defineProperty(fila, "scrollLeft", { value: x, configurable: true }); fireEvent.scroll(fila); return visibles(); };
    expect(en(0)).toEqual(["despues"]);
    expect(en(600)).toEqual(["antes", "despues"]);
    fila.scrollBy = vi.fn() as never;
    fireEvent.click(container.querySelector('.lectura-mas[data-lado="antes"]')!);
    expect(fila.scrollBy).toHaveBeenCalledWith({ left: -216, behavior: "auto" });
    expect(en(1240)).toEqual(["antes"]);
    // Las flechas no estorban a quien va con teclado.
    expect(within(screen.getByRole("navigation", { name: "Lecturas de esta misa" })).getAllByRole("button")).toHaveLength(17);
    expect(await violaciones(container)).toEqual([]);
  }, 20000);
});

describe("accesos y función apagada", () => {
  const es = { params: Promise.resolve({ lang: "es" }) };

  it("la portada enseña el Evangelio del día sin texto bíblico", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-27T10:00:00Z"), toFake: ["Date"] });
    const html = renderToStaticMarkup(await Portada(es));
    vi.useRealTimers();
    const tarjeta = html.slice(html.indexOf("data-evangelio="), html.indexOf("</section>", html.indexOf("data-evangelio=")));
    for (const dato of ["Evangelio del día", "Mc 4,1-20", "Miércoles de la semana III", "Verde", 'href="/es/lecturas"']) expect(tarjeta).toContain(dato);
    expect(html).not.toContain("enseñar cerca del mar");
    expect(await evangelioDeHoy("es", new Date("2030-01-01T10:00:00Z"))).toBeNull();
  });

  it("en Biblia se elige entre escuchar y leer, y la elección vale para todos los libros", async () => {
    render(await Biblia(es));
    const libro = screen.getByRole("button", { name: /^Éxodo/ });
    fireEvent.click(libro);
    const panel = within(document.getElementById(libro.getAttribute("aria-controls")!)!);
    expect(panel.getByRole("link", { name: "Éxodo 3" }).getAttribute("href")).toContain("/es/oir/");
    fireEvent.click(panel.getByRole("button", { name: "Leer" }));
    expect(panel.getByRole("link", { name: "Leer Éxodo 3" }).getAttribute("href")).toBe("/es/biblia/leer?libro=ex&capitulo=3");
    expect(panel.getAllByRole("link")).toHaveLength(40);
  });

  it("apagada no deja ningún acceso", async () => {
    vi.stubEnv("TEXTO_BIBLICO_ACTIVO", "");
    const portada = renderToStaticMarkup(await Portada(es));
    const biblia = renderToStaticMarkup(await Biblia(es));
    for (const html of [portada, biblia]) expect(html).not.toMatch(/data-evangelio|\/lecturas|\/leer|>Leer</);
    await expect(PaginaLecturas(es)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    await expect(PaginaCapitulo(es)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(renderToStaticMarkup(await PaginaLeer({ searchParams: Promise.resolve({ libro: "ex", capitulo: "3" }) }))).toContain("Pronto");
  });
});

it("la respuesta de la API lleva el rango que usa el calendario", async () => {
  const dia = (await (await lecturasGET(new Request(`http://audite.test/api/lecturas?fecha=${HOY}`))).json()) as LecturasDelDia;
  expect(dia).toMatchObject(RANGO);
});
