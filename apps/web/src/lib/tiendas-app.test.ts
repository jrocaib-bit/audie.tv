import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tiendasDelServidor, tiendasVisibles } from "./tiendas-app";

afterEach(() => vi.unstubAllEnvs());

function fuentes(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = path.join(dir, nombre);
    if (statSync(ruta).isDirectory()) return fuentes(ruta);
    return /\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) ? [ruta] : [];
  });
}

describe("tiendas", () => {
  it("no publica enlaces mientras las tiendas no están abiertas", () => {
    expect(tiendasVisibles(undefined)).toBeNull();
    expect(tiendasVisibles("false")).toBeNull();
    expect(tiendasVisibles("true")?.apple).toContain("apps.apple.com");
    expect(JSON.stringify(tiendasVisibles("false")) ?? "").not.toContain("placeholder.tv.audite.app");
  });

  it("en servidor lee STORES_LIVE: «true» abre las tiendas; sin definir o «false», no", () => {
    vi.stubEnv("STORES_LIVE", "true");
    expect(tiendasDelServidor()).toEqual(tiendasVisibles("true"));
    vi.stubEnv("STORES_LIVE", "false");
    expect(tiendasDelServidor()).toBeNull();
    vi.stubEnv("STORES_LIVE", undefined);
    expect(tiendasDelServidor()).toBeNull();
  });

  it("ningún Client Component lee STORES_LIVE ni llama a tiendasDelServidor (sin desajuste de hidratación)", () => {
    const clientes = fuentes(path.resolve("apps/web/src")).filter((ruta) => /^\s*["']use client["']/.test(readFileSync(ruta, "utf8")));
    expect(clientes.length).toBeGreaterThan(10);
    for (const ruta of clientes) {
      const texto = readFileSync(ruta, "utf8");
      expect(texto, ruta).not.toContain("STORES_LIVE");
      expect(texto, ruta).not.toMatch(/tiendasDelServidor\s*\(/);
      expect(texto, ruta).not.toMatch(/import[^;]*\btiendasDelServidor\b/);
      expect(texto, ruta).not.toMatch(/tiendasVisibles\(\s*\)/);
    }
    const tiendas = readFileSync(path.resolve("apps/web/src/lib/tiendas-app.ts"), "utf8");
    expect(tiendas).not.toMatch(/tiendasVisibles\([^)]*=\s*process\.env/);
  });

  it("los Server Components padres calculan las tiendas y las pasan como prop", () => {
    const sitio = readFileSync(path.resolve("apps/web/src/components/sitio.tsx"), "utf8");
    expect(sitio).toContain("tiendas={tiendasDelServidor()}");
    expect(readFileSync(path.resolve("apps/web/src/app/[lang]/app/page.tsx"), "utf8")).toContain("tiendas={tiendasDelServidor()}");
    expect(readFileSync(path.resolve("apps/web/src/app/[lang]/suscripcion/page.tsx"), "utf8")).toContain("tiendas={tiendasDelServidor()}");
  });
});
