import { describe, expect, it } from "vitest";
import { ESPERA_CAMBIO_MS, ESTADO_INICIAL, asentar, confirmar, empezarGesto, paginaDe } from "./carrusel-logica";

const paso = 300;
const base = { paso, n: 3, indice: 1 };

describe("paginaDe", () => {
  it("redondea a la página más cercana dentro de los límites", () => {
    expect(paginaDe(0, paso, 3)).toBe(0);
    expect(paginaDe(440, paso, 3)).toBe(1);
    expect(paginaDe(460, paso, 3)).toBe(2);
    expect(paginaDe(9999, paso, 3)).toBe(2);
    expect(paginaDe(-50, paso, 3)).toBe(0);
    expect(paginaDe(100, 0, 3)).toBe(0);
  });
});

describe("asentar el carrusel", () => {
  it("un deslizamiento a la izquierda pide el siguiente una sola vez aunque se asiente dos veces", () => {
    let e = empezarGesto(ESTADO_INICIAL);
    const a = asentar(e, { ...base, x: 600, ahora: 0 });
    expect(a.asiento).toEqual({ tipo: "cambiar", i: 2 });
    e = a.estado;
    // Final del impulso y temporizador de respaldo: el segundo no pide nada.
    const b = asentar(e, { ...base, x: 600, ahora: 100 });
    expect(b.asiento).toEqual({ tipo: "nada" });
  });

  it("deslizar a la derecha pide el anterior", () => {
    const a = asentar(empezarGesto(ESTADO_INICIAL), { ...base, x: 0, ahora: 0 });
    expect(a.asiento).toEqual({ tipo: "cambiar", i: 0 });
  });

  it("un desplazamiento programado nunca pide cambio, solo recoloca si quedó a medias", () => {
    expect(asentar(ESTADO_INICIAL, { ...base, x: 600, ahora: 0 }).asiento).toEqual({ tipo: "recolocar", i: 1 });
    expect(asentar(ESTADO_INICIAL, { ...base, x: 0, ahora: 0 }).asiento).toEqual({ tipo: "recolocar", i: 1 });
    expect(asentar(ESTADO_INICIAL, { ...base, x: 300, ahora: 0 }).asiento).toEqual({ tipo: "nada" });
  });

  it("tras confirmar el cambio, el siguiente gesto vuelve a funcionar (tres seguidos)", () => {
    let e = ESTADO_INICIAL;
    const pedidos: number[] = [];
    for (let k = 0; k < 3; k += 1) {
      e = empezarGesto(e);
      const r = asentar(e, { ...base, x: 600, ahora: k * 1000 });
      e = r.estado;
      if (r.asiento.tipo === "cambiar") pedidos.push(r.asiento.i);
      // Asentado repetido antes de que llegue el nuevo episodio.
      const dup = asentar(e, { ...base, x: 600, ahora: k * 1000 + 50 });
      e = dup.estado;
      if (dup.asiento.tipo === "cambiar") pedidos.push(dup.asiento.i);
      // Llega el nuevo episodio: nueva clave, el carrusel se recoloca en el centro.
      e = confirmar(e);
      expect(asentar(e, { ...base, x: 300, ahora: k * 1000 + 100 }).asiento).toEqual({ tipo: "nada" });
    }
    expect(pedidos).toEqual([2, 2, 2]);
  });

  it("si quien manda no confirma, pasado el plazo se puede volver a pedir", () => {
    const a = asentar(empezarGesto(ESTADO_INICIAL), { ...base, x: 600, ahora: 0 });
    const b = asentar(empezarGesto(a.estado), { ...base, x: 600, ahora: ESPERA_CAMBIO_MS + 1 });
    expect(b.asiento).toEqual({ tipo: "cambiar", i: 2 });
  });

  it("un gesto que vuelve a su sitio no pide nada", () => {
    expect(asentar(empezarGesto(ESTADO_INICIAL), { ...base, x: 330, ahora: 0 }).asiento).toEqual({ tipo: "recolocar", i: 1 });
    expect(asentar(empezarGesto(ESTADO_INICIAL), { ...base, x: 300, ahora: 0 }).asiento).toEqual({ tipo: "nada" });
  });
});
