import { describe, expect, it } from "vitest";
import { CLAVE_VUELTA, guardarVuelta, olvidarVuelta, rutaAppDeVuelta, tomarVuelta } from "./vuelta";

function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return { datos, getItem: async (k: string) => datos.get(k) ?? null, setItem: async (k: string, v: string) => void datos.set(k, v), removeItem: async (k: string) => void datos.delete(k) };
}

describe("vuelta a la lectura tras entrar en la cuenta", () => {
  it("guarda fecha, misa, lectura y opción, y la devuelve una sola vez", async () => {
    const a = almacen();
    await guardarVuelta(a, { fecha: "2027-05-15", misa: "vigilia", lectura: 1, opcion: 2 });
    expect(await tomarVuelta(a)).toBe("/lecturas?fecha=2027-05-15&misa=vigilia&lectura=1&opcion=2");
    expect(await tomarVuelta(a)).toBeNull();
  });

  it("si se deja, no queda nada", async () => {
    const a = almacen();
    await guardarVuelta(a, { fecha: "2027-01-27" });
    await olvidarVuelta(a);
    expect(await tomarVuelta(a)).toBeNull();
  });

  it("no guarda ni devuelve nada que no sea una lectura", async () => {
    const a = almacen();
    await guardarVuelta(a, { fecha: "2027-02-30" });
    await guardarVuelta(a, { fecha: "2027-01-27", misa: "x&next=//evil.com" });
    expect(a.datos.size).toBe(0);
    for (const mala of ["//evil.com", "https://evil.com", "/es/sala", "/reto/adviento-isaias", "/lecturas?fecha=2027-01-27", "/es/lecturas?fecha=2027-01-27&x=1", "audite://auth/callback", "", null, 7]) {
      expect(rutaAppDeVuelta(mala), String(mala)).toBeNull();
      if (typeof mala === "string") expect(await tomarVuelta(almacen({ [CLAVE_VUELTA]: mala }))).toBeNull();
    }
  });

  it("si el almacenamiento falla, no rompe la entrada", async () => {
    const roto = { getItem: async () => Promise.reject(new Error("lleno")), setItem: async () => Promise.reject(new Error("lleno")), removeItem: async () => Promise.reject(new Error("lleno")) };
    await guardarVuelta(roto, { fecha: "2027-01-27" });
    expect(await tomarVuelta(roto)).toBeNull();
  });
});
