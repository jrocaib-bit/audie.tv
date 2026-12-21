/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tiendasVisibles } from "@/lib/tiendas-app";

const medir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/medicion", () => ({ medir }));
vi.mock("@/components/formularios", () => ({ FormularioLanzamiento: () => null }));
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...resto }: { href: string; children: React.ReactNode; onClick?: (e: React.MouseEvent) => void } & Record<string, unknown>) => (
    <a href={href} {...resto} onClick={(e) => { e.preventDefault(); onClick?.(e); }}>{children}</a>
  ),
}));

import { PaywallWeb } from "./paywall-web";
import { PaginaApp } from "@/app/app/pagina";

afterEach(() => {
  cleanup();
  medir.mockClear();
  vi.unstubAllEnvs();
});

const TIENDAS = tiendasVisibles("true");

describe("paywall: «Avísame» y tiendas", () => {
  it("pulsar «Avísame» emite cta_clicked con form_id avisame_app", () => {
    render(<PaywallWeb lang="es" />);
    fireEvent.click(screen.getByText("Avísame"));
    const clics = medir.mock.calls.filter(([nombre]) => nombre === "cta_clicked");
    expect(clics).toEqual([["cta_clicked", { form_id: "avisame_app", cta_id: "membresia_avisame", ubicacion: "membresia", idioma: "es", plataforma: "web" }]]);
  });

  it("solo con ver el paywall no hay cta_clicked (sí paywall_view)", () => {
    render(<PaywallWeb lang="es" />);
    expect(medir.mock.calls.map(([nombre]) => nombre)).toEqual(["paywall_view"]);
  });

  it("el cliente no lee STORES_LIVE: con la variable a «true» pero sin prop sigue «Avísame»", () => {
    vi.stubEnv("STORES_LIVE", "true");
    const html = renderToStaticMarkup(<PaywallWeb lang="es" />);
    expect(html).toContain("Avísame");
    expect(html).not.toContain("App Store");
  });

  it("con la prop tiendas, servidor y cliente pintan lo mismo: App Store y Google Play, sin «Avísame»", () => {
    const servidor = renderToStaticMarkup(<PaywallWeb lang="es" tiendas={TIENDAS} />);
    expect(servidor).toContain("App Store");
    expect(servidor).toContain("Google Play");
    expect(servidor).not.toContain("Avísame");
    const { container } = render(<PaywallWeb lang="es" tiendas={TIENDAS} />);
    expect(container.innerHTML).toBe(servidor);
  });

  it("/app: enlaces a tiendas solo con la prop, nunca por la variable de entorno", () => {
    vi.stubEnv("STORES_LIVE", "true");
    expect(renderToStaticMarkup(<PaginaApp marca="m" idioma="es" />)).not.toContain("apps.apple.com");
    const con = renderToStaticMarkup(<PaginaApp marca="m" idioma="es" tiendas={TIENDAS} />);
    expect(con).toContain("apps.apple.com");
    expect(con).toContain("play.google.com");
  });
});
