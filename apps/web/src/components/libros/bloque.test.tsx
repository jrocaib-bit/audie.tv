/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { BloqueLibro, SubrayadoLibro } from "@audite/domain";
import { BloqueTexto } from "./bloque";

vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode } & Record<string, unknown>) => <a href={href} {...resto}>{children}</a>,
}));

beforeAll(() => {
  const estilo = document.createElement("style");
  estilo.textContent = readFileSync(path.resolve(import.meta.dirname, "libros.css"), "utf8");
  document.head.append(estilo);
});
afterEach(cleanup);

const parrafo = (id: string, texto: string): BloqueLibro => ({ id, tipo: "parrafo", texto, html: texto, referencias: [] });

function montar(bloques: BloqueLibro[], subrayados: SubrayadoLibro[] = []) {
  render(
    <article className="lector-cuerpo">
      {bloques.map((bloque) => (
        <BloqueTexto key={bloque.id} lang="es" bloque={bloque} subrayados={subrayados.filter((s) => s.bloque_id === bloque.id)} notas={[]} marcado={false} activo={false} rutaVuelta="/es/libros/x/leer" onActivar={() => {}} />
      ))}
    </article>,
  );
  const caja = (id: string) => document.getElementById(id) as HTMLElement;
  return { caja, p: (id: string) => caja(id).querySelector("p") as HTMLElement };
}

describe("separador de escena en la web", () => {
  it("se centra, con más aire arriba y antes del párrafo siguiente", () => {
    const { caja, p } = montar([parrafo("a", "Uno."), parrafo("b", "*"), parrafo("c", "Dos."), parrafo("d", "Tres.")]);
    expect(getComputedStyle(p("b")).textAlign).toBe("center");
    expect(getComputedStyle(p("b")).letterSpacing).toBe("0.3em");
    expect(["a", "b", "c", "d"].map((id) => getComputedStyle(caja(id)).marginTop)).toEqual(["1.1em", "2em", "2em", "1.1em"]);
  });

  it("el asterisco sigue visible y con el mismo anclaje para subrayados", () => {
    const { caja, p } = montar([parrafo("b", "*")], [{ id: "s1", bloque_id: "b", inicio: 0, fin: 1 } as SubrayadoLibro]);
    expect(p("b").textContent).toBe("*");
    expect(caja("b").dataset.largo).toBe("1");
    expect(p("b").querySelector('[data-o="0"]')?.getAttribute("data-subrayado")).toBe("s1");
  });

  it("un asterisco dentro de una frase no cambia", () => {
    const { caja, p } = montar([parrafo("a", "Una frase con * dentro."), parrafo("b", "Otra.")]);
    expect(caja("a").hasAttribute("data-separador")).toBe(false);
    expect(p("a").className).toBe("");
    expect(getComputedStyle(p("a")).textAlign).not.toBe("center");
    expect(getComputedStyle(caja("b")).marginTop).toBe("1.1em");
  });
});
