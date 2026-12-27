import { describe, expect, it, vi } from "vitest";
import { hrefDePasoAdviento } from "./precio";
import { accionReto, ctaInscripcionReto, destinoTrasEntrar, hrefEntrarConNext, hrefEntrarParaReto, hrefEntrarParaSala, rutaInternaSegura, rutaLugarLectura, rutaRetoSegura } from "./retos-cuenta";

const MALAS = ["//evil.com", "https://evil.com", "/es/sala?x=1", "/es/sala#hash", "/es/sala\\evil", "/es/otra-ruta", "/es/../es/sala", "/es/sala/", "", "/" + "a".repeat(130)];

describe("rutaInternaSegura", () => {
  it.each(["/es/sala", "/en/sala", "/es/sala/gn-01", "/reto/adviento-isaias", "/es/retos", "/es/retos/profecias-pasion"])("acepta %s", (r) => {
    expect(rutaInternaSegura(r)).toBe(r);
  });
  it.each(MALAS)("rechaza %s", (r) => {
    expect(rutaInternaSegura(r)).toBeNull();
  });
  it("rechaza no strings", () => {
    expect(rutaInternaSegura(null)).toBeNull();
    expect(rutaInternaSegura(42)).toBeNull();
  });
  it("rutaRetoSegura es alias", () => {
    expect(rutaRetoSegura("/es/sala")).toBe("/es/sala");
  });
});

describe("hrefEntrar y destino", () => {
  it("sala", () => {
    expect(hrefEntrarParaSala("es")).toBe("/es/entrar?next=%2Fes%2Fsala");
    expect(hrefEntrarParaSala("en")).toBe("/en/entrar?next=%2Fen%2Fsala");
  });
  it("ruta insegura: sin next", () => {
    expect(hrefEntrarConNext("es", "//evil.com")).toBe("/es/entrar");
    expect(hrefEntrarConNext("xx1", "/reto/adviento-isaias")).toBe("/es/entrar?next=%2Freto%2Fadviento-isaias");
  });
  it("destinoTrasEntrar", () => {
    expect(destinoTrasEntrar("/en/sala")).toBe("/en/sala");
    expect(destinoTrasEntrar("https://evil.com")).toBe("/escuchar");
    expect(destinoTrasEntrar(null, "/x")).toBe("/x");
  });
  it("accionReto", () => {
    expect(accionReto(true, "es", "/reto/a")).toEqual({ tipo: "guardar" });
    expect(accionReto(false, "es", "/reto/adviento-isaias")).toEqual({ tipo: "entrar", href: "/es/entrar?next=%2Freto%2Fadviento-isaias" });
  });
});


describe("retos con cuenta", () => {
  it("sin sesión lleva a entrar con la vuelta al reto y no guarda", () => {
    const escribir = vi.fn();
    const accion = accionReto(false, "es", "/reto/adviento-isaias");
    if (accion.tipo === "guardar") escribir();
    expect(escribir).not.toHaveBeenCalled();
    expect(accion).toEqual({ tipo: "entrar", href: "/es/entrar?next=%2Freto%2Fadviento-isaias" });
  });
  it("con sesión guarda", () => {
    expect(accionReto(true, "es", "/reto/gn-01")).toEqual({ tipo: "guardar" });
  });
  it("idioma raro cae a es y ruta insegura no se propaga", () => {
    expect(hrefEntrarParaReto("../x", "/reto/a")).toBe("/es/entrar?next=%2Freto%2Fa");
    expect(hrefEntrarParaReto("en", "https://evil.test")).toBe("/en/entrar");
  });
  it("acepta rutas de reto", () => {
    expect(rutaRetoSegura("/reto/adviento-isaias")).toBe("/reto/adviento-isaias");
    expect(rutaRetoSegura("/en/retos")).toBe("/en/retos");
    expect(rutaRetoSegura("/es/retos/adviento-isaias")).toBe("/es/retos/adviento-isaias");
  });
  it("rechaza open redirect", () => {
    for (const malo of ["//evil.test", "https://evil.test", "/\\evil.test", "/reto/../../x", "/reto//evil.test", "javascript:alert(1)", "/escuchar", "/reto/a?x=1", "/reto/a#h", "reto/a", "/reto/a%2F..", "", null, undefined, 5]) {
      expect(rutaRetoSegura(malo)).toBeNull();
      expect(destinoTrasEntrar(malo)).toBe("/escuchar");
    }
  });
  it("vuelve al reto tras entrar", () => {
    expect(destinoTrasEntrar("/reto/adviento-isaias")).toBe("/reto/adviento-isaias");
  });
  it("oír un paso de Adviento sin sesión entra con next al reto; con sesión escucha", () => {
    const cuenta = hrefEntrarParaReto("es", "/reto/adviento-isaias");
    expect(cuenta).toBe("/es/entrar?next=%2Freto%2Fadviento-isaias");
    expect(hrefDePasoAdviento(false, "/ahora?e=is-02", cuenta)).toBe("/es/entrar?next=%2Freto%2Fadviento-isaias");
    expect(hrefDePasoAdviento(true, "/ahora?e=is-02", cuenta)).toBe("/ahora?e=is-02");
    const marcar = accionReto(false, "es", "/reto/adviento-isaias");
    expect(marcar.tipo === "entrar" && marcar.href).toBe(cuenta);
  });
});

describe("ctaInscripcionReto (ruta pública /{lang}/retos/{id})", () => {
  const ruta = "/es/retos/adviento-isaias";
  const destino = "/es/catalogo/is-02";
  it("sin sesión lleva a entrar con vuelta al reto y no emite", () => {
    expect(ctaInscripcionReto("sin-sesion", "es", ruta, destino)).toEqual({ href: "/es/entrar?next=%2Fes%2Fretos%2Fadviento-isaias", emitir: false });
  });
  it("con sesión y sin inscribir lleva al episodio y emite challenge_started", () => {
    expect(ctaInscripcionReto("pendiente", "es", ruta, destino)).toEqual({ href: destino, emitir: true });
  });
  it("ya inscrito lleva al episodio sin volver a emitir", () => {
    expect(ctaInscripcionReto("inscrito", "es", ruta, destino)).toEqual({ href: destino, emitir: false });
  });
  it("mientras carga (y en el HTML de servidor) es el enlace al episodio y no emite", () => {
    expect(ctaInscripcionReto("cargando", "es", ruta, destino)).toEqual({ href: destino, emitir: false });
  });
});

describe("vuelta a las lecturas del día", () => {
  const BUENAS = [
    "/es/lecturas?fecha=2027-01-27",
    "/en/lecturas?fecha=2027-01-27",
    "/es/lecturas?fecha=2027-05-15&misa=vigilia&lectura=4",
    "/es/lecturas?fecha=2027-12-25&misa=dia&lectura=5&opcion=2",
    `/es/lecturas?fecha=2027-11-09&misa=memoria-${"a".repeat(67)}&lectura=17&opcion=4`,
  ];
  it.each(BUENAS)("acepta %s y vuelve ahí", (ruta) => {
    expect(rutaInternaSegura(ruta)).toBe(ruta);
    expect(destinoTrasEntrar(ruta)).toBe(ruta);
    const next = new URL(`https://audite.tv${hrefEntrarConNext("es", ruta)}`).searchParams.get("next");
    expect(destinoTrasEntrar(next)).toBe(ruta);
    // Resuelta contra el sitio, nunca sale de él.
    expect(new URL(ruta, "https://audite.tv").origin).toBe("https://audite.tv");
  });
  it("la ruta que se construye es la que se acepta", () => {
    expect(rutaLugarLectura("es", { fecha: "2027-01-27" })).toBe(BUENAS[0]);
    expect(rutaLugarLectura("es", { fecha: "2027-12-25", misa: "dia", lectura: 5, opcion: 2 })).toBe(BUENAS[3]);
  });
  it.each([
    "/es/lecturas", "/es/lecturas?", "/es/lecturas?fecha=", "/es/lecturas?fecha=2027-02-30", "/es/lecturas?fecha=2027-01-27&", "/es/lecturas?fecha=2027-01-27#x",
    "/es/lecturas?fecha=2027-01-27&next=//evil.com", "/es/lecturas?fecha=2027-01-27&misa=//evil.com", "/es/lecturas?fecha=2027-01-27&misa=", "/es/lecturas?fecha=2027-01-27&misa=a%2F..",
    "/es/lecturas?fecha=2027-01-27&lectura=0", "/es/lecturas?fecha=2027-01-27&lectura=100", "/es/lecturas?fecha=2027-01-27&lectura=-1", "/es/lecturas?fecha=2027-01-27&opcion=0",
    "/es/lecturas?lectura=1&fecha=2027-01-27", "/es/lecturas?fecha=2027-01-27&fecha=2027-01-28", "/es/lecturas?fecha=2027-01-27&mock=premium", "/es/lecturas?fecha=2027-01-27\n", "/es/lecturas?fecha=2027-01-27%0d%0a",
    "//evil.com/es/lecturas?fecha=2027-01-27", "https://evil.com/es/lecturas?fecha=2027-01-27", "/\\evil.com/es/lecturas?fecha=2027-01-27", "/es//lecturas?fecha=2027-01-27", "/es/../lecturas?fecha=2027-01-27", "/fr/lecturas?fecha=2027-01-27",
    "/es/lecturas/x?fecha=2027-01-27", "javascript:alert(1)//es/lecturas?fecha=2027-01-27", " /es/lecturas?fecha=2027-01-27", `/es/lecturas?fecha=2027-01-27&misa=${"a".repeat(200)}`,
  ])("rechaza %j", (mala) => {
    expect(rutaInternaSegura(mala)).toBeNull();
    expect(destinoTrasEntrar(mala)).toBe("/escuchar");
    expect(hrefEntrarConNext("es", mala)).toBe("/es/entrar");
  });
});
