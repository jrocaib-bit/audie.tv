import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PESTANAS, RUTAS_PESTANAS } from "../ui/pestanas";

const leer = (ruta: string) => readFileSync(path.resolve(import.meta.dirname, ruta), "utf8");

// Integración app: la barra de este árbol es `TabBar` con cinco pestañas y Libros es una de ellas.
describe("Libros como pestaña de la barra", () => {
  const layout = leer("../app/_layout.tsx");
  it("Libros va junto a La sala y la barra tiene cinco pestañas", () => {
    expect(PESTANAS.map((p) => p.href)).toEqual(["/", "/escuchar", "/retos", "/sala", "/libros"]);
    expect(layout).toContain("PESTANAS.map((p) => ({ href: p.href, icono: p.icono, etiqueta: t[p.etiqueta] }))");
    expect(layout).toContain("actual={activa}");
    expect(RUTAS_PESTANAS).toContain("/libros");
    expect(RUTAS_PESTANAS).not.toContain("/sala/libros");
    expect(leer("../app/libros.tsx")).toContain('from "../vistas/Libros"');
    // Pestañas de ancho fijo dentro de una píldora compacta y centrada, y etiqueta que cabe a 390 sin cortarse.
    const barra = leer("../ui/TabBar.tsx");
    expect(barra).toContain("width: ancho, minHeight: 52");
    expect(barra).toContain("width: anchoPildora(pestanas.length, ventana), maxWidth: \"100%\"");
    expect(barra).toContain("adjustsFontSizeToFit");
    // La barra es una píldora flotante: separada de los bordes, redondeada, con sombra y con el punto de acento en la activa.
    expect(barra).toContain("paddingHorizontal: BARRA.margenLateral, paddingBottom: margenInferiorBarra(insets.bottom), alignItems: \"center\"");
    expect(barra).toContain("borderRadius: BARRA.radio");
    expect(barra).toContain("boxShadow: SOMBRA_FLOTANTE");
    expect(barra).toContain("backgroundColor: activa ? c.accent");
    // Flota sobre el contenido junto al mini reproductor, y las pantallas reservan su alto.
    expect(layout).toContain('<View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>');
    expect(layout).toContain("<HuecoInferiorContext.Provider value={enPestana ? hueco : null}>");
    for (const pantalla of ["../app/index.tsx", "../vistas/Caminos.tsx", "../app/retos.tsx", "../vistas/Biblioteca.tsx", "../vistas/Libros.tsx", "../app/ajustes.tsx"]) expect(leer(pantalla)).toContain("paddingBottom: 32 + hueco");
    expect(layout).toContain('paddingBottom: path === "/sala" ? hueco : 0');
  });
  it("la ficha de la estantería enlaza a la pantalla de ficha, que existe", () => {
    expect(leer("../app/libros/[slug].tsx")).toContain("export default function FichaLibro");
    expect(leer("./estanteria.tsx")).toContain("ETIQUETA_VER_LIBRO");
  });
});
