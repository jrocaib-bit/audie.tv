import type { BloqueLibro, CapituloLibro } from "@audite/domain";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SANGRIA } from "../lector-estilo";
import { TEMAS_LECTOR } from "../lector-temas";
import { construirItems } from "./items";

// React Native no carga en Vitest: se sustituye por etiquetas HTML que conservan el estilo.
vi.mock("react-native", () => {
  const plano = (estilo: unknown): object => (Array.isArray(estilo) ? Object.assign({}, ...estilo.map(plano)) : (estilo as object) ?? {});
  const caja = (etiqueta: string) => ({ style, children }: { style?: unknown; children?: ReactNode }) => createElement(etiqueta, { style: plano(style) }, children);
  return { Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default }, Text: caja("span"), View: caja("div"), Pressable: caja("div") };
});
vi.mock("../esqueleto", () => ({ Bloque: () => null, usePulso: () => 1 }));
vi.mock("../almacen", () => ({ guardarMedidas: async () => {}, leerMedidas: async () => null }));

const { TextoBloque, estiloTexto } = await import("./texto");
const { MedidorCapitulo } = await import("./medidor");
const { PaginaLector } = await import("./pagina");
const { lineasEstimadas } = await import("./usar-medidas");

const tema = TEMAS_LECTOR.dia;
const parrafo = (id: string, texto: string): BloqueLibro => ({ id, tipo: "parrafo", texto, html: texto, referencias: [] });
const capitulo: CapituloLibro = {
  id: "prologo", tipo: "prologo", orden: 0, numero: null, titulo: "Título", es_adelanto: true,
  bloques: [parrafo("a", "Primero."), parrafo("b", "Segundo con * dentro."), parrafo("c", "*"), parrafo("d", "Tercero."), parrafo("e", "Cuarto.")],
};
const separador = capitulo.bloques[2] as BloqueLibro;

/** De cada bloque pintado, si va con sangría. */
const sangrias = (html: string) => capitulo.bloques.map((b) => html.includes(`<span>${SANGRIA}</span><span>${b.texto}</span>`));
const pintar = (elemento: ReactElement) => renderToStaticMarkup(elemento);

describe("separador de escena en la app", () => {
  it("va centrado aunque el texto esté justificado, y el asterisco sigue visible", () => {
    for (const justificado of [true, false]) expect(estiloTexto(separador, 18, tema, justificado).textAlign).toBe("center");
    const html = pintar(createElement(TextoBloque, { bloque: separador, tamano: 18, tema, acento: tema.ink, sangria: false, subrayados: [], seleccion: null, marcado: false, justificado: true }));
    expect(html).toContain("text-align:center");
    expect(html).toContain("<span>*</span>");
  });

  it("un asterisco dentro de una frase no cambia la alineación", () => {
    const frase = capitulo.bloques[1] as BloqueLibro;
    expect(estiloTexto(frase, 18, tema, true)).toEqual(estiloTexto(parrafo("x", "Una frase."), 18, tema, true));
    expect(estiloTexto(frase, 18, tema, true).textAlign).toBe("justify");
  });

  it("la medición y la página pintan las mismas sangrías", () => {
    const esperadas = [false, true, false, false, true];
    const medido = pintar(createElement(MedidorCapitulo, { capitulo, tamano: 18, ancho: 320, tema, justificado: true, alTerminar: () => {} }));
    expect(sangrias(medido)).toEqual(esperadas);

    const plan = construirItems({
      indice: [capitulo], capitulos: { prologo: capitulo }, medidas: { prologo: lineasEstimadas(capitulo, 18, 320) },
      tamano: 18, altoPagina: 600, premium: true, bloqueados: new Set(),
    });
    expect(plan.items).toHaveLength(1);
    const nada = () => {};
    const pagina = pintar(createElement(PaginaLector, {
      item: plan.items[0]!, capitulo, ancho: 376, alto: 700, margen: 28, superior: 50, inferior: 50, tamano: 18, tema, acento: tema.ink,
      subrayados: [], marcadores: [], seleccion: null, vista: "premium", alToque: nada, alMantener: nada, alAbrirEpisodio: nada, alSuscribir: nada, alEntrar: nada,
    }));
    expect(sangrias(pagina)).toEqual(esperadas);
    for (const html of [medido, pagina]) expect(html.match(/text-align:center/g)).toHaveLength(1);
  });

  it("la estimación por caracteres da una línea al separador", () => {
    expect(lineasEstimadas(capitulo, 18, 320)[3]).toBe(1);
  });
});
