import { describe, expect, it } from "vitest";
import { episodioAMedias, parseEpisodioActual, segundoDeArranque } from "./actual";

describe("episodio actual", () => {
  it("valida el id guardado y cae en el de por defecto", () => {
    expect(parseEpisodioActual("gn-02", ["gn-01", "gn-02"], "gn-01")).toBe("gn-02");
    expect(parseEpisodioActual('"gn-02"', ["gn-01", "gn-02"], "gn-01")).toBe("gn-02");
    expect(parseEpisodioActual("zz-99", ["gn-01"], "gn-01")).toBe("gn-01");
    expect(parseEpisodioActual(null, ["gn-01"], null)).toBeNull();
    expect(parseEpisodioActual(42, ["gn-01"], "gn-01")).toBe("gn-01");
  });
  it("arranca donde se pide, y donde se dejó si no se pide nada", () => {
    expect(segundoDeArranque(undefined, 42, 600)).toBe(42);
    expect(segundoDeArranque(94.8, 42, 600)).toBe(94.8);
    expect(segundoDeArranque(0, 42, 600)).toBe(0);
    expect(segundoDeArranque(900, 42, 600)).toBe(600);
    expect(segundoDeArranque(Number.NaN, 42, 600)).toBe(42);
  });
  it("elige el episodio a medias más reciente", () => {
    const eps = {
      "gn-01": { positionSeconds: 10, updatedAt: "2026-11-01T00:00:00Z", completed: false },
      "gn-02": { positionSeconds: 50, updatedAt: "2026-11-05T00:00:00Z", completed: false },
      "gn-03": { positionSeconds: 90, updatedAt: "2026-11-09T00:00:00Z", completed: true },
      "gn-04": { positionSeconds: 0, updatedAt: "2026-11-10T00:00:00Z", completed: false },
    };
    expect(episodioAMedias(eps)).toBe("gn-02");
    expect(episodioAMedias(eps, "gn-02")).toBe("gn-01");
    expect(episodioAMedias({})).toBeNull();
  });
});
