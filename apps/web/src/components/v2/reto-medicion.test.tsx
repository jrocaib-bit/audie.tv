/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const medir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/medicion", () => ({ medir }));
vi.mock("@/lib/auth-web", () => ({ sesionWeb: async () => ({ userId: "u1", email: null, proveedor: "correo" }) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("cuando=2026-12-05") }));
vi.mock("@/components/library", () => ({ useLibrary: () => ({ settings: { uiLocale: "es" }, catalog: { episodes: [] } }) }));
vi.mock("@/components/bucle-cuadro", () => ({ BucleCuadro: () => null }));
vi.mock("@/components/sala/lienzo", () => ({ Lienzo: () => null }));
vi.mock("@/components/hueco-adviento-o1", () => ({ HuecoAdvientoO1: () => null }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode } & Record<string, unknown>) => <a href={href} {...resto}>{children}</a>,
}));

const CLAVE = "audite.retos.v1";

beforeEach(() => {
  vi.resetModules();
  window.localStorage.clear();
  Element.prototype.scrollIntoView = () => undefined;
});

afterEach(() => {
  cleanup();
  medir.mockClear();
});

async function montar() {
  const { RetoV2 } = await import("./reto");
  const { RETOS } = await import("@/lib/retos");
  const reto = RETOS.find((r) => r.id === "adviento-isaias")!;
  render(<RetoV2 reto={reto} />);
  await act(async () => {});
}

describe("RetoV2 (/reto/{id}) y challenge_started", () => {
  it("con sesión y progreso local, montar o recargar no reemite challenge_started", async () => {
    window.localStorage.setItem(CLAVE, JSON.stringify({ "adviento-isaias": { hechos: [1, 2], fechas: ["2026-12-01"] } }));
    await montar();
    expect(screen.getByText(/Seguir/)).toBeTruthy();
    cleanup();
    await montar();
    expect(medir).not.toHaveBeenCalled();
  });

  it("control: sin progreso, pulsar «Empezar» sí emite challenge_started una vez", async () => {
    await montar();
    expect(medir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Empezar"));
    expect(medir.mock.calls).toEqual([["challenge_started", { reto_id: "adviento-isaias" }]]);
  });
});
