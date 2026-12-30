import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const leer = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), "utf8");

describe("compras en las pantallas", () => {
  it("el botón de compra se apaga sin precio y mientras se procesa", () => {
    const paywall = leer("../app/suscripcion.tsx");
    expect(paywall).toContain("const conPrecio = puedeComprar(elegida);");
    expect(paywall).toContain("disabled={ocupado || !conPrecio}");
    expect(leer("../ui/Basicos.tsx")).toContain("disabled={disabled}");
  });
  it("sin sesión lleva a la cuenta antes de abrir la hoja de Apple", () => {
    const comprar = leer("../app/suscripcion.tsx").split("async function comprar()")[1]!;
    expect(comprar.indexOf('router.push("/cuenta?para=suscripcion")')).toBeGreaterThan(0);
    expect(comprar.indexOf('router.push("/cuenta?para=suscripcion")')).toBeLessThan(comprar.indexOf("comprarNativo("));
  });
  it("el layout escucha a StoreKit desde el arranque", () => {
    expect(leer("../app/_layout.tsx")).toContain("<EscuchaCompras />");
  });
});
