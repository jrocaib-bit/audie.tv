import { describe, expect, it, vi } from "vitest";
import { PRODUCTOS, PURCHASES_ENABLED } from "./config";
import { ahorroAnual, TIENDA_DEMO, lineasDePaywall, pedirCompra, puedeComprar, textoRenovacion, urlCondiciones, urlPrivacidad } from "./tienda";

describe("paywall de StoreKit", () => {
  it("lee el precio localizado y la semana gratis de la tienda", () => {
    const lineas = lineasDePaywall({ entorno: "tienda", tienda: TIENDA_DEMO });
    expect(lineas.map((linea) => [linea.plan, linea.precio, linea.pruebaDias, linea.origen])).toEqual([
      ["mensual", "1,99 €", 7, "tienda"],
      ["anual", "8,00 €", 7, "tienda"],
    ]);
  });

  it("usa el precio fijo solo en web y en desarrollo", () => {
    for (const entorno of ["web", "dev"] as const) {
      const lineas = lineasDePaywall({ entorno, tienda: TIENDA_DEMO });
      expect(lineas.every((linea) => linea.origen === "estatico")).toBe(true);
      expect(lineas.find((linea) => linea.plan === "anual")?.precio).toBe("8,00 €");
    }
    const vacia = lineasDePaywall({ entorno: "tienda", tienda: null });
    expect(vacia.every((linea) => linea.precio === "" && linea.pruebaDias === null)).toBe(true);
  });

  it("usa los identificadores de producto de Audite Premium", () => {
    expect(PRODUCTOS.mensual.apple).toBe("audite.premium.mensual");
    expect(PRODUCTOS.anual.apple).toBe("audite.premium.anual");
  });

  it("con el flag apagado no llama a requestPurchase", async () => {
    const requestPurchase = vi.fn(async () => {});
    const resultado = await pedirCompra(false, TIENDA_DEMO[1]!.id, { requestPurchase });
    expect(resultado).toBe("omitida");
    expect(requestPurchase).not.toHaveBeenCalled();
  });

  it("las compras están encendidas", async () => {
    expect(PURCHASES_ENABLED).toBe(true);
    const requestPurchase = vi.fn(async () => {});
    expect(await pedirCompra(PURCHASES_ENABLED, "audite.premium.anual", { requestPurchase })).toBe("pedida");
    expect(requestPurchase).toHaveBeenCalledExactlyOnceWith("audite.premium.anual");
  });

  it("sin precio de la tienda no se puede comprar", () => {
    const sinCargar = lineasDePaywall({ entorno: "tienda", tienda: null });
    expect(sinCargar.some(puedeComprar)).toBe(false);
    expect(puedeComprar(undefined)).toBe(false);
    expect(lineasDePaywall({ entorno: "tienda", tienda: TIENDA_DEMO }).every(puedeComprar)).toBe(true);
    // Si Apple solo devuelve un plan, el otro sigue cerrado.
    expect(lineasDePaywall({ entorno: "tienda", tienda: [TIENDA_DEMO[0]!] }).map(puedeComprar)).toEqual([true, false]);
  });

  it("dice la prueba, el precio, el periodo, la renovación y que se cancela en Ajustes", () => {
    const es = textoRenovacion("es", { plan: "anual", precio: "8,00 €", pruebaDias: 7 });
    for (const parte of ["7 días gratis", "8,00 € al año", "Se renueva automáticamente", "24 h", "Ajustes"]) expect(es).toContain(parte);
    const en = textoRenovacion("en", { plan: "mensual", precio: "$1.99", pruebaDias: null });
    for (const parte of ["$1.99 per month", "Renews automatically", "24 hours", "Settings"]) expect(en).toContain(parte);
    expect(en).not.toContain("free");
    expect(textoRenovacion("es", { plan: "anual", precio: "", pruebaDias: null })).toBe("");
  });

  it("enlaza los textos legales en el idioma de la app", () => {
    expect([urlCondiciones("es"), urlPrivacidad("es")]).toEqual(["https://audite.tv/es/condiciones", "https://audite.tv/es/privacidad"]);
    expect([urlCondiciones("en"), urlPrivacidad("en")]).toEqual(["https://audite.tv/en/condiciones", "https://audite.tv/en/privacidad"]);
  });
});

describe("ahorro del plan anual", () => {
  it("8 € al año frente a 1,99 € al mes es un 66 %", () => {
    expect(ahorroAnual("1,99 €", "8,00 €")).toBe(66);
    expect(ahorroAnual("", "8,00 €")).toBeNull();
    expect(ahorroAnual("1,99 €", "30,00 €")).toBeNull();
  });
});
