import { describe, expect, it } from "vitest";
import {
  ESPERA_BUSQUEDA_MS,
  accionDeDeslizar,
  actualizarBusqueda,
  actualizarIntencion,
  destinoDeSalto,
  duracionTransicion,
  esDeslizarHorizontal,
  limitar,
  nuevaBusqueda,
  nuevaIntencion,
  posicionMostrada,
  sonandoMostrado,
  xASegundos,
  xInicial,
} from "./reproductor";

describe("xASegundos", () => {
  it("convierte la coordenada en segundos", () => {
    expect(xASegundos(0, 300, 600)).toBe(0);
    expect(xASegundos(150, 300, 600)).toBe(300);
    expect(xASegundos(300, 300, 600)).toBe(600);
  });
  it("se queda en los límites si el dedo sale de la barra", () => {
    expect(xASegundos(-80, 300, 600)).toBe(0);
    expect(xASegundos(900, 300, 600)).toBe(600);
  });
  it("devuelve 0 sin ancho o sin duración", () => {
    expect(xASegundos(50, 0, 600)).toBe(0);
    expect(xASegundos(50, 300, 0)).toBe(0);
    expect(xASegundos(Number.NaN, 300, 600)).toBe(0);
  });
});

describe("xInicial", () => {
  it("usa locationX si cae dentro de la barra", () => {
    expect(xInicial({ locationX: 40, pageX: 64, origen: 24, ancho: 300 })).toBe(40);
  });
  it("usa la página menos el origen si locationX no cuadra", () => {
    expect(xInicial({ locationX: 9, pageX: 120, origen: 24, ancho: 300 })).toBe(9);
    expect(xInicial({ locationX: 512, pageX: 120, origen: 24, ancho: 300 })).toBe(96);
    expect(xInicial({ locationX: Number.NaN, pageX: 120, origen: 24, ancho: 300 })).toBe(96);
  });
  it("el arrastre suma dx al punto inicial", () => {
    const x = xInicial({ locationX: 100, pageX: 124, origen: 24, ancho: 300 }) + 50;
    expect(xASegundos(x, 300, 300)).toBe(150);
  });
});

describe("limitar", () => {
  it("acota y trata NaN como el mínimo", () => {
    expect(limitar(5, 0, 3)).toBe(3);
    expect(limitar(-1, 0, 3)).toBe(0);
    expect(limitar(Number.NaN, 0, 3)).toBe(0);
  });
});

describe("posición optimista", () => {
  it("se mantiene mientras el reproductor trae la posición vieja", () => {
    const b = nuevaBusqueda(120, 1000);
    const sigue = actualizarBusqueda(b, 30, 1250);
    expect(sigue).toBe(b);
    expect(posicionMostrada(30, sigue)).toBe(120);
  });
  it("se descarta cuando el reproductor informa una posición cercana", () => {
    const b = nuevaBusqueda(120, 1000);
    expect(actualizarBusqueda(b, 121.2, 1250)).toBeNull();
    expect(actualizarBusqueda(b, 118.6, 1250)).toBeNull();
  });
  it("caduca a los dos segundos", () => {
    const b = nuevaBusqueda(120, 1000);
    expect(actualizarBusqueda(b, 30, 1000 + ESPERA_BUSQUEDA_MS - 1)).toBe(b);
    expect(actualizarBusqueda(b, 30, 1000 + ESPERA_BUSQUEDA_MS)).toBeNull();
    expect(posicionMostrada(30, null)).toBe(30);
  });
  it("no vuelve a activarse cuando el audio sigue avanzando tras llegar", () => {
    let b = actualizarBusqueda(nuevaBusqueda(120, 0), 120.2, 250);
    expect(b).toBeNull();
    b = actualizarBusqueda(b, 123, 1500);
    expect(posicionMostrada(123, b)).toBe(123);
  });
});

describe("saltos de 15 s", () => {
  it("tres toques seguidos avanzan 45 s aunque el estado siga atrasado", () => {
    let b = null as ReturnType<typeof nuevaBusqueda> | null;
    const real = 100;
    for (const ahora of [0, 120, 240]) {
      b = actualizarBusqueda(b, real, ahora);
      b = nuevaBusqueda(destinoDeSalto(real, b, 15, 3600), ahora);
    }
    expect(b?.objetivo).toBe(145);
  });
  it("hacia atrás también se acumula y no baja de 0", () => {
    let b = nuevaBusqueda(destinoDeSalto(20, null, -15, 600), 0);
    expect(b.objetivo).toBe(5);
    b = nuevaBusqueda(destinoDeSalto(20, actualizarBusqueda(b, 20, 100), -15, 600), 100);
    expect(b.objetivo).toBe(0);
  });
  it("no pasa de la duración", () => {
    expect(destinoDeSalto(590, null, 15, 600)).toBe(600);
  });
  it("si la búsqueda ya llegó parte de la posición real", () => {
    const b = actualizarBusqueda(nuevaBusqueda(115, 0), 115.4, 300);
    expect(destinoDeSalto(115.4, b, 15, 600)).toBeCloseTo(130.4);
  });
});

describe("play y pausa inmediatos", () => {
  it("enseña lo pedido hasta que el reproductor lo confirma", () => {
    const i = nuevaIntencion(true, 0);
    expect(sonandoMostrado(false, actualizarIntencion(i, false, 100))).toBe(true);
    expect(actualizarIntencion(i, true, 200)).toBeNull();
  });
  it("caduca si el reproductor no responde", () => {
    const i = nuevaIntencion(false, 0);
    expect(actualizarIntencion(i, true, 1499)).toBe(i);
    expect(actualizarIntencion(i, true, 1500)).toBeNull();
    expect(sonandoMostrado(true, null)).toBe(true);
  });
});

describe("barra del mini reproductor", () => {
  it("anima un intervalo los avances pequeños", () => {
    expect(duracionTransicion(0.1, 0.101, 250)).toBe(250);
  });
  it("salta al momento al buscar o retroceder", () => {
    expect(duracionTransicion(0.1, 0.5, 250)).toBe(0);
    expect(duracionTransicion(0.5, 0.1, 250)).toBe(0);
    expect(duracionTransicion(0.5, 0.5, 250)).toBe(0);
  });
});

describe("deslizar el mini reproductor", () => {
  it("izquierda es siguiente y derecha es anterior", () => {
    expect(accionDeDeslizar(-80, 0)).toBe("siguiente");
    expect(accionDeDeslizar(80, 0)).toBe("anterior");
  });
  it("un gesto corto y lento no hace nada", () => {
    expect(accionDeDeslizar(-30, 0.1)).toBeNull();
  });
  it("un gesto corto pero rápido cuenta", () => {
    expect(accionDeDeslizar(-25, -0.9)).toBe("siguiente");
  });
  it("solo toma el gesto si es claramente horizontal", () => {
    expect(esDeslizarHorizontal(20, 4)).toBe(true);
    expect(esDeslizarHorizontal(20, 18)).toBe(false);
    expect(esDeslizarHorizontal(8, 0)).toBe(false);
  });
});
