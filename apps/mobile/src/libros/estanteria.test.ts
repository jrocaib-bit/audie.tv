import { describe, expect, it } from "vitest";
import { botonesFicha as botonesDominio, etiquetaLomo, type Disponibilidad, type VistaLector } from "@audite/domain";
import { cargarEstanteriaApp, leerVolumenes, urlCubierta, urlLomo } from "./estanteria-datos";

const bruto = (volumen: number, extra: Record<string, unknown> = {}) => ({
  volumen, id: `libro-${volumen}`, libro: "Libro", titulo: `Título ${volumen}`, subtitulo: "S", rotulo: "R", color: "#805F36", sinopsis: "Una frase; otra frase.",
  credito_obra: "Obra, 1500–1510", borrador: false, episodios_total: 3, disponibilidad: "lectura",
  episodios_destacados: [{ episodio_id: "ep-1", etiqueta: "Libro 1–2", titulo: "Uno" }], ...extra,
});

describe("estantería en la app", () => {
  it("construye las URL de lomo y cubierta con la base de la web", () => {
    expect(urlLomo("http://127.0.0.1:43123/", 3)).toBe("http://127.0.0.1:43123/api/libros/portada/lomo-03.webp");
    expect(urlCubierta("http://x.test", 12)).toBe("http://x.test/api/libros/portada/cubierta-12-480.webp");
  });

  it("lee los volúmenes en orden, limpia rayas y descarta lo que no encaja", () => {
    const lista = leerVolumenes({ volumenes: [bruto(2), bruto(1), bruto(99), { basura: true }, bruto(3, { disponibilidad: "otra" }), null] });
    expect(lista.map((v) => v.volumen)).toEqual([1, 2]);
    expect(lista[0]?.episodios_destacados[0]?.etiqueta).toBe("Libro 1 a 2");
    expect(lista[0]?.sinopsis).not.toMatch(/[;–—]/);
    expect(lista[0]?.credito_obra).toBe("Obra, 1500 a 1510");
    expect(leerVolumenes(null)).toEqual([]);
    expect(leerVolumenes({ volumenes: "x" })).toEqual([]);
  });

  it("acepta 1 a 17 y el 19 con salto en el 18, en orden, y descarta 0, 21 y decimales", () => {
    const conSalto = [19, ...Array.from({ length: 17 }, (_, i) => 17 - i)].map((n) => bruto(n));
    const lista = leerVolumenes({ volumenes: [...conSalto, bruto(21), bruto(0), bruto(18.5), bruto(-1)] });
    expect(lista.map((v) => v.volumen)).toEqual([...Array.from({ length: 17 }, (_, i) => i + 1), 19]);
    expect(urlLomo("http://x.test", 19)).toBe("http://x.test/api/libros/portada/lomo-19.webp");
    expect(urlCubierta("http://x.test", 19, 960)).toBe("http://x.test/api/libros/portada/cubierta-19-960.webp");
  });

  it("acepta los 20 volúmenes en orden y descarta el 21", () => {
    const lista = leerVolumenes({ volumenes: Array.from({ length: 21 }, (_, i) => bruto(21 - i)) });
    expect(lista.map((v) => v.volumen)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(urlLomo("http://x.test", 20)).toBe("http://x.test/api/libros/portada/lomo-20.webp");
    expect(urlCubierta("http://x.test", 20)).toBe("http://x.test/api/libros/portada/cubierta-20-480.webp");
  });

  it("los volúmenes 12, 15 y 19 salen con episodios limpios y el 19 sin crédito de portada", () => {
    const ep = (episodio_id: string, etiqueta: string) => ({ episodio_id, etiqueta, titulo: "Episodio inventado" });
    const lista = leerVolumenes({
      volumenes: [
        bruto(19, { libro: "1 Juan, 2 Juan, 3 Juan", credito_obra: "", episodios_destacados: [ep("1jn-01", "1 Juan 1–2"), ep("2jn-01", "2 Juan"), ep("3jn-01", "3 Juan")] }),
        bruto(15, { episodios_destacados: [ep("jn-01", "Juan 1"), ep("jn-04", "Juan 4 — 5")] }),
        bruto(12, { episodios_destacados: [ep("jn-01", "Juan 1–2"), ep("jn-03", "Juan 3")] }),
      ],
    });
    expect(lista.map((v) => v.volumen)).toEqual([12, 15, 19]);
    const [doce, quince, diecinueve] = lista;
    expect(doce?.episodios_destacados.map((e) => e.episodio_id)).not.toContain("jn-05");
    expect(quince?.episodios_destacados.map((e) => e.episodio_id)).not.toContain("jn-02");
    expect(doce?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["Juan 1 a 2", "Juan 3"]);
    expect(quince?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["Juan 1", "Juan 4 a 5"]);
    expect(diecinueve?.episodios_destacados.map((e) => e.etiqueta)).toEqual(["1 Juan 1 a 2", "2 Juan", "3 Juan"]);
    expect(diecinueve?.credito_obra).toBe("");
    for (const v of lista) expect(JSON.stringify(v), v.id).not.toMatch(/[;—–]/);
  });

  it("el lomo lleva la misma etiqueta accesible que en la web", () => {
    const v = leerVolumenes({ volumenes: [bruto(3, { titulo: "Hacia las cuatro de la tarde", libro: "Juan" })] })[0]!;
    expect(etiquetaLomo(v)).toBe("Volumen 3, Hacia las cuatro de la tarde, Juan. Abrir ficha");
  });

  it("si la red falla, no es ok o no hay datos, devuelve null y se conserva la lista", async () => {
    expect(await cargarEstanteriaApp("http://x.test", (async () => { throw new Error("sin red"); }) as typeof fetch)).toBeNull();
    expect(await cargarEstanteriaApp("http://x.test", (async () => new Response("{}", { status: 404 })) as typeof fetch)).toBeNull();
    expect(await cargarEstanteriaApp("http://x.test", (async () => new Response(JSON.stringify({ volumenes: [] }))) as typeof fetch)).toBeNull();
    const pedidas: string[] = [];
    const ok = await cargarEstanteriaApp("http://x.test/", (async (url: string) => { pedidas.push(url); return new Response(JSON.stringify({ volumenes: [bruto(1)] })); }) as unknown as typeof fetch);
    expect(pedidas).toEqual(["http://x.test/api/libros/estanteria"]);
    expect(ok?.map((v) => v.id)).toEqual(["libro-1"]);
  });

  // Integración app: apps/web no está en esta rama. La app usa los botones del dominio compartido con la web.
  it("los botones salen del dominio para todos los estados y solo hay botones en lectura", () => {
    const vistas: (VistaLector | null)[] = [null, "sin-sesion", "gratuito", "premium"];
    const disponibilidades: Disponibilidad[] = ["lectura", "preparandose", "borrador"];
    for (const vista of vistas) for (const disp of disponibilidades) for (const progreso of [false, true]) {
      const botones = botonesDominio(vista, disp, { progreso });
      expect(botones).toEqual(botonesDominio(vista, disp, { progreso }));
      if (disp !== "lectura") expect(botones).toEqual([]);
      else expect(botones.length).toBeGreaterThan(0);
    }
  });
});
