import { describe, expect, it } from "vitest";
import { urisAPrecargar } from "./precarga-obras";

describe("urisAPrecargar", () => {
  const base = "https://audite.tv";
  it("pide solo las remotas, sin repetir y sin vacíos", () => {
    const srcs = ["/obras/a-960.webp", "", null, "/obras/a-960.webp", "/obras/b-960.webp", undefined];
    expect(urisAPrecargar(srcs, new Set(), base)).toEqual(["https://audite.tv/obras/a-960.webp", "https://audite.tv/obras/b-960.webp"]);
  });
  it("no pide las obras que van en el bundle", () => {
    expect(urisAPrecargar(["/obras/reto-profecias_pp-01.webp"], new Set(), base)).toEqual([]);
  });
  it("no vuelve a pedir lo ya encargado", () => {
    expect(urisAPrecargar(["/obras/a-960.webp"], new Set(["https://audite.tv/obras/a-960.webp"]), base)).toEqual([]);
  });
});
