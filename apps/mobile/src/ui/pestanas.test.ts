import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { tx } from "../textos";
import { PESTANAS, REDIRECCIONES, RUTAS_PESTANAS, SEGMENTOS_BIBLIA, conBarra, pestanaActiva, segmentoActivo } from "./pestanas";

vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { BARRA, anchoPestana, anchoPildora } = await import("./barra-flotante");

const app = (ruta: string) => path.resolve(import.meta.dirname, "../app", ruta);
const leer = (ruta: string) => readFileSync(app(ruta), "utf8");

describe("las cinco pestañas", () => {
  it("van en orden Hoy, Biblia, Retos, La sala y Libros", () => {
    expect(PESTANAS.map((p) => [p.href, p.etiqueta])).toEqual([
      ["/", "tabHoy"],
      ["/escuchar", "tabBiblia"],
      ["/retos", "tabRetos"],
      ["/sala", "tabSala"],
      ["/libros", "tabLibros"],
    ]);
  });
  it("tienen etiqueta corta en es y en", () => {
    expect(PESTANAS.map((p) => tx("es")[p.etiqueta])).toEqual(["Hoy", "Biblia", "Retos", "La sala", "Libros"]);
    expect(PESTANAS.map((p) => tx("en")[p.etiqueta])).toEqual(["Today", "Bible", "Challenges", "The gallery", "Books"]);
  });
  it("la pestaña Biblia no usa /biblia, que sigue siendo el índice", () => {
    expect(PESTANAS.map((p) => p.href)).not.toContain("/biblia");
    expect(RUTAS_PESTANAS).not.toContain("/biblia");
    expect(leer("biblia.tsx")).not.toContain("Redirect");
    expect(leer("biblia.tsx")).toContain("export default");
    expect(leer("../vistas/Biblioteca.tsx")).toContain('router.push("/biblia")');
  });
  it("la píldora es compacta: no llega a los bordes a 390 y cada pestaña mide al menos 44", () => {
    const ancho = anchoPildora(PESTANAS.length, 390);
    expect(390 - ancho).toBeGreaterThanOrEqual(2 * 36);
    expect(anchoPestana(PESTANAS.length, 390)).toBe(BARRA.anchoPestana);
    expect(BARRA.anchoPestana).toBeGreaterThanOrEqual(44);
    expect(BARRA.alto).toBeGreaterThanOrEqual(44);
  });
  it.each([320, 360, 375, 390, 430])("a %i px las cinco caben dentro de la píldora y la píldora dentro de la pantalla", (ventana) => {
    const pestana = anchoPestana(PESTANAS.length, ventana);
    const pildora = anchoPildora(PESTANAS.length, ventana);
    expect(pestana).toBeGreaterThanOrEqual(44);
    expect(pildora).toBeLessThanOrEqual(ventana - 2 * BARRA.margenLateral);
    // 2 px del borde, que restan sitio por dentro.
    expect(pestana * PESTANAS.length).toBeLessThanOrEqual(pildora - 2 * BARRA.rellenoPildora - 2);
  });
  it("cada pestaña tiene un icono distinto", () => {
    expect(new Set(PESTANAS.map((p) => p.icono)).size).toBe(PESTANAS.length);
  });
});

describe("resaltado por segmento", () => {
  it.each([
    ["/", "/"],
    ["/escuchar", "/escuchar"],
    ["/escuchar/caminos", "/escuchar"],
    ["/retos", "/retos"],
    ["/sala", "/sala"],
    ["/libros", "/libros"],
    ["/libros/gen-antes", "/libros"],
    ["/libros/gen-antes/leer", "/libros"],
  ])("%s resalta %s", (ruta, pestana) => {
    expect(pestanaActiva(ruta)).toBe(pestana);
  });
  it.each(["/ajustes", "/biblia", "/librosos", "/reto/adviento-isaias"])("%s no resalta ninguna", (ruta) => {
    expect(pestanaActiva(ruta)).toBeNull();
  });
  it("Ajustes enseña la barra", () => {
    expect(conBarra("/ajustes")).toBe(true);
  });
  it("la barra se ve en la ficha de un libro y no en el lector ni en otras pantallas", () => {
    for (const p of PESTANAS) expect(conBarra(p.href)).toBe(true);
    expect(conBarra("/escuchar/caminos")).toBe(true);
    expect(conBarra("/libros/gen-antes")).toBe(true);
    expect(conBarra("/libros/gen-antes/leer")).toBe(false);
    expect(conBarra("/ahora")).toBe(false);
    expect(conBarra("/reto/adviento-isaias")).toBe(false);
    expect(leer("libros/[slug].tsx")).toContain("paddingBottom: 32 + hueco");
  });
});

describe("segmentados", () => {
  it("Biblia abre en Biblioteca, y La sala y Libros no tienen segmentos", () => {
    expect(SEGMENTOS_BIBLIA.map((s) => [s.href, tx("es")[s.etiqueta]])).toEqual([["/escuchar", "Biblioteca"], ["/escuchar/caminos", "Caminos"]]);
    expect(PESTANAS.filter((p) => p.segmentos).map((p) => p.href)).toEqual(["/escuchar"]);
    expect(segmentoActivo(SEGMENTOS_BIBLIA, "/escuchar").href).toBe("/escuchar");
  });
  it("el segmento activo sale de la URL", () => {
    expect(segmentoActivo(SEGMENTOS_BIBLIA, "/escuchar/caminos").href).toBe("/escuchar/caminos");
    expect(segmentoActivo(SEGMENTOS_BIBLIA, "/otra").href).toBe("/escuchar");
  });
  it("cambiar de segmento sustituye la URL y cada URL monta su vista", () => {
    const layout = readFileSync(path.resolve(import.meta.dirname, "SegmentosLayout.tsx"), "utf8");
    expect(layout).toContain("activo={activo.href}");
    expect(layout).toContain('if (href !== path) router.replace(href as "/");');
    expect(leer("escuchar/_layout.tsx")).toContain("<SegmentosLayout pestana={PESTANAS[1]} />");
    expect(existsSync(app("sala/_layout.tsx"))).toBe(false);
    expect(PESTANAS[1].segmentos).toBe(SEGMENTOS_BIBLIA);
    expect(leer("escuchar/index.tsx")).toContain('from "../../vistas/Biblioteca"');
    expect(leer("escuchar/caminos.tsx")).toContain('from "../../vistas/Caminos"');
    expect(leer("sala/index.tsx")).toContain('from "../../vistas/Sala"');
    expect(leer("libros.tsx")).toContain('from "../vistas/Libros"');
  });
  it("el segmentado es accesible y de 44 de alto", () => {
    const seg = readFileSync(path.resolve(import.meta.dirname, "Segmentado.tsx"), "utf8");
    expect(seg).toContain('accessibilityRole="tablist"');
    expect(seg).toContain('role="tab" selected={sel}');
    expect(seg).toContain("minHeight: 44");
  });
});

describe("redirecciones", () => {
  it("llevan las rutas viejas a su sitio nuevo", () => {
    expect(REDIRECCIONES).toEqual({
      "/biblioteca": "/escuchar",
      "/catalogo": "/escuchar",
      "/camino": "/escuchar/caminos",
      "/caminos": "/escuchar/caminos",
      "/sala/libros": "/libros",
    });
  });
  it.each(Object.keys(REDIRECCIONES))("%s es un Redirect a su destino", (ruta) => {
    const fuente = leer(`${ruta.slice(1)}.tsx`);
    expect(fuente).toContain('import { Redirect } from "expo-router";');
    expect(fuente).toContain(`<Redirect href={REDIRECCIONES["${ruta}"]} />`);
  });
  it("cada destino es una ruta de pestaña que existe", () => {
    for (const destino of Object.values(REDIRECCIONES)) {
      expect(RUTAS_PESTANAS).toContain(destino);
      const archivo = destino === "/escuchar" ? `${destino.slice(1)}/index.tsx` : `${destino.slice(1)}.tsx`;
      expect(existsSync(app(archivo))).toBe(true);
    }
  });
  it("/libros es la pestaña: ni ella ni la ficha ni el lector redirigen", () => {
    expect(leer("libros.tsx")).not.toContain("Redirect");
    expect(leer("libros/[slug].tsx")).not.toContain("Redirect");
    expect(leer("libros/[slug]/leer.tsx")).not.toContain("Redirect");
    expect(Object.keys(REDIRECCIONES).filter((r) => r.startsWith("/libros"))).toEqual([]);
  });
  it("/sala y /biblia no redirigen", () => {
    expect(Object.keys(REDIRECCIONES)).not.toContain("/sala");
    expect(Object.keys(REDIRECCIONES)).not.toContain("/biblia");
    expect(existsSync(app("sala.tsx"))).toBe(false);
  });
  it("los enlaces internos apuntan a las rutas nuevas", () => {
    const hoy = leer("index.tsx");
    expect(hoy).not.toMatch(/"\/(camino|biblioteca|sala\/libros|catalogo)"/);
    expect(hoy).toContain('router.push("/libros")');
    expect(hoy).toContain('router.push("/escuchar/caminos")');
    expect(hoy).toContain('router.push("/escuchar")');
    expect(leer("retos.tsx")).toContain('router.navigate("/escuchar/caminos")');
    const biblioteca = leer("../vistas/Biblioteca.tsx");
    expect(biblioteca).toContain('router.push("/libros")');
    expect(biblioteca).not.toContain("/sala/libros");
  });
});
