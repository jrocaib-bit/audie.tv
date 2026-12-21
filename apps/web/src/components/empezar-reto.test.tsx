/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EstadoInscripcionReto } from "@audite/domain";

const estado = vi.hoisted(() => ({ valor: "sin-sesion" as EstadoInscripcionReto }));
const medir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/medicion", () => ({ medir }));
vi.mock("@/lib/retos-inscripcion", () => ({ estadoInscripcionReto: async () => estado.valor }));
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...resto }: { href: string; children: React.ReactNode; onClick?: (e: React.MouseEvent) => void } & Record<string, unknown>) => (
    <a href={href} {...resto} onClick={(e) => { e.preventDefault(); onClick?.(e); }}>{children}</a>
  ),
}));

import { EmpezarReto } from "./empezar-reto";

afterEach(() => {
  cleanup();
  medir.mockClear();
});

const DESTINO = "/es/catalogo/is-02";
const boton = <EmpezarReto lang="es" retoId="adviento-isaias" destino={DESTINO} etiqueta="Empieza el reto" />;

async function montar(valor: EstadoInscripcionReto) {
  estado.valor = valor;
  render(boton);
  await act(async () => {});
  return screen.getByText("Empieza el reto").closest("a")!;
}

describe("«Empezar» en /es/retos/{id}", () => {
  it("el HTML de servidor es el enlace al episodio (sin depender de la sesión)", () => {
    const html = renderToStaticMarkup(boton);
    expect(html).toContain(`href="${DESTINO}"`);
    expect(html).toContain('data-inscripcion="cargando"');
  });

  it("sin sesión lleva a entrar con vuelta al reto y no emite challenge_started", async () => {
    const a = await montar("sin-sesion");
    expect(a.getAttribute("href")).toBe("/es/entrar?next=%2Fes%2Fretos%2Fadviento-isaias");
    fireEvent.click(a);
    expect(medir).not.toHaveBeenCalled();
  });

  it("con sesión emite challenge_started una sola vez y sigue al episodio", async () => {
    const a = await montar("pendiente");
    expect(a.getAttribute("href")).toBe(DESTINO);
    fireEvent.click(a);
    expect(medir).toHaveBeenCalledWith("challenge_started", { reto_id: "adviento-isaias" });
    fireEvent.click(a);
    expect(medir).toHaveBeenCalledTimes(1);
    expect(a.getAttribute("href")).toBe(DESTINO);
  });

  it("ya inscrito: solo navega al episodio, sin emitir", async () => {
    const a = await montar("inscrito");
    expect(a.getAttribute("href")).toBe(DESTINO);
    fireEvent.click(a);
    expect(medir).not.toHaveBeenCalled();
  });
});
