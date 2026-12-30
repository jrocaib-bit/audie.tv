import { describe, expect, it } from "vitest";
import {
  BLOQUES_HOY,
  CLAVE_PREFERENCIAS_HOY,
  PREFERENCIAS_INICIALES,
  alCambiarDia,
  alternarVisible,
  bloquesDeHoy,
  diaLocal,
  hayAlgoQuitado,
  msHastaManana,
  quitarBloque,
  restaurarHoy,
  vuelveManana,
  mover,
  ordenar,
  parseHuella,
  parsePreferenciasHoy,
  puedeMover,
  desfijar,
  estaFijado,
  fijadosPrimero,
  fijar,
  moverFijado,
  quitadoDe,
  quitar,
  serializarPreferenciasHoy,
  visibles,
  volverAMostrar,
  type Huella,
  type ListaOrdenada,
} from "./hoy-preferencias";

describe("preferencias de Hoy", () => {
  it("usa una clave propia y versionada", () => {
    expect(CLAVE_PREFERENCIAS_HOY).toBe("audite.hoy.preferencias.v1");
    expect(BLOQUES_HOY).toEqual(["evangelio", "camino", "en-curso", "continuar", "historias"]);
  });

  it("una entrada corrupta cae al valor por defecto", () => {
    for (const malo of [null, undefined, "", "{no", "[1,2]", 7, [], { version: 4, bloques: { orden: ["historias"] } }, { version: "2" }, "null"]) {
      expect(parsePreferenciasHoy(malo)).toEqual(PREFERENCIAS_INICIALES);
    }
  });

  it("limpia lo que no son identificadores y conserva lo válido", () => {
    const p = parsePreferenciasHoy(JSON.stringify({ version: 1, bloques: { orden: ["historias", 3, "historias", " ", "camino"], ocultos: "x" }, tarjetas: { ocultos: ["reto:a", null] } }));
    expect(p.bloques).toEqual({ orden: ["historias", "camino"], ocultos: [] });
    expect(p.tarjetas).toEqual({ orden: [] });
    expect(p.quitados).toEqual([{ clave: "reto:a", huella: null, en: "" }]);
    expect(parsePreferenciasHoy(serializarPreferenciasHoy(p))).toEqual(p);
  });

  it("sin preferencias, el orden es el de por defecto y todo se ve", () => {
    expect(visibles(BLOQUES_HOY, PREFERENCIAS_INICIALES.bloques)).toEqual([...BLOQUES_HOY]);
  });

  it("oculta y vuelve a mostrar sin perder el sitio", () => {
    const oculto = alternarVisible(PREFERENCIAS_INICIALES.bloques, "continuar");
    expect(visibles(BLOQUES_HOY, oculto)).toEqual(["evangelio", "camino", "en-curso", "historias"]);
    expect(ordenar(BLOQUES_HOY, oculto)).toEqual([...BLOQUES_HOY]);
    expect(visibles(BLOQUES_HOY, alternarVisible(oculto, "continuar"))).toEqual([...BLOQUES_HOY]);
  });

  it("reordena con subir y bajar, y no se sale de los extremos", () => {
    let lista: ListaOrdenada = PREFERENCIAS_INICIALES.bloques;
    lista = mover(BLOQUES_HOY, lista, "historias", -1);
    lista = mover(BLOQUES_HOY, lista, "historias", -1);
    expect(visibles(BLOQUES_HOY, lista)).toEqual(["evangelio", "camino", "historias", "en-curso", "continuar"]);
    expect(mover(BLOQUES_HOY, lista, "evangelio", -1)).toBe(lista);
    expect(puedeMover(BLOQUES_HOY, lista, "evangelio")).toEqual({ subir: false, bajar: true });
    expect(puedeMover(BLOQUES_HOY, lista, "continuar")).toEqual({ subir: true, bajar: false });
  });

  it("el Evangelio entra el primero para quien ya ordenó Hoy, y después respeta su sitio", () => {
    const guardada: ListaOrdenada = { orden: ["historias", "camino", "en-curso", "continuar"], ocultos: ["continuar"] };
    const { disponibles, lista } = bloquesDeHoy(guardada, true);
    expect(visibles(disponibles, lista)).toEqual(["evangelio", "historias", "camino", "en-curso"]);
    const movida = mover(disponibles, lista, "evangelio", 1);
    expect(bloquesDeHoy(movida, true).lista).toBe(movida);
    expect(visibles(disponibles, movida)[1]).toBe("evangelio");
    expect(visibles(disponibles, bloquesDeHoy(PREFERENCIAS_INICIALES.bloques, true).lista)[0]).toBe("evangelio");
  });

  it("con las lecturas apagadas el Evangelio no figura, ni siquiera al editar", () => {
    const { disponibles, lista } = bloquesDeHoy({ orden: ["evangelio", "historias"], ocultos: [] }, false);
    expect(ordenar(disponibles, lista)).toEqual(["historias", "camino", "en-curso", "continuar"]);
  });

  it("un contenido empezado nuevo aparece visible al final de su grupo", () => {
    const guardado: ListaOrdenada = { orden: ["reto:b", "libro:exodo", "reto:a"], ocultos: ["reto:a"] };
    const disponibles = ["libro:exodo", "libro:nuevo", "reto:a", "reto:b", "reto:nuevo"];
    expect(ordenar(disponibles, guardado)).toEqual(["reto:b", "libro:exodo", "libro:nuevo", "reto:a", "reto:nuevo"]);
    expect(visibles(disponibles, guardado)).toEqual(["reto:b", "libro:exodo", "libro:nuevo", "reto:nuevo"]);
    expect(ordenar(["libro:solo"], { orden: ["reto:a"], ocultos: [] })).toEqual(["libro:solo"]);
  });

  it("lo que ya no está disponible no se pinta pero conserva su sitio guardado", () => {
    const guardado: ListaOrdenada = { orden: ["libro:viejo", "reto:a", "reto:b"], ocultos: ["libro:viejo"] };
    expect(visibles(["reto:a", "reto:b"], guardado)).toEqual(["reto:a", "reto:b"]);
    const movido = mover(["reto:a", "reto:b"], guardado, "reto:b", -1);
    expect(movido.orden).toEqual(["reto:b", "reto:a", "libro:viejo"]);
    expect(movido.ocultos).toEqual(["libro:viejo"]);
  });
});

describe("preferencias viejas y quitar de Hoy", () => {
  const huellaLibro: Huella = { tipo: "libro", capituloId: "c2", bloqueId: "b7", ratio: null, actualizado: "2026-11-24T10:00:00Z" };
  const huellaReto: Huella = { tipo: "reto", hechos: 2, episodios: { "x-01": { s: 600, c: true }, "x-02": { s: 600, c: true }, "x-03": { s: 30, c: false } }, actualizado: "2026-11-24T10:00:00Z" };

  it("lee la versión 1 guardada: conserva bloques y orden, y sus tarjetas ocultas pasan a quitadas sin huella", () => {
    const v1 = {
      version: 1,
      bloques: { orden: ["en-curso", "camino", "continuar", "historias"], ocultos: ["continuar"] },
      tarjetas: { orden: ["reto:ordinario-salmos", "libro:genesis"], ocultos: ["libro:genesis"] },
    };
    const p = parsePreferenciasHoy(JSON.stringify(v1));
    expect(p).toEqual({
      version: 3,
      bloques: v1.bloques,
      tarjetas: { orden: ["reto:ordinario-salmos", "libro:genesis"] },
      quitados: [{ clave: "libro:genesis", huella: null, en: "" }],
      fijados: [],
    });
    expect(JSON.parse(serializarPreferenciasHoy(p)).version).toBe(3);
    expect(parsePreferenciasHoy(serializarPreferenciasHoy(p))).toEqual(p);
  });

  it("la versión 1 sin tarjetas ni bloques da listas vacías", () => {
    expect(parsePreferenciasHoy({ version: 1 })).toEqual(PREFERENCIAS_INICIALES);
  });

  it("quitar guarda la huella y volver a mostrar la borra", () => {
    let p = quitar(PREFERENCIAS_INICIALES, "libro:genesis", huellaLibro, "2026-11-25T09:00:00Z");
    p = quitar(p, "reto:a", huellaReto, "2026-11-25T09:01:00Z");
    expect(quitadoDe(p, "libro:genesis")).toEqual({ clave: "libro:genesis", huella: huellaLibro, en: "2026-11-25T09:00:00Z" });
    expect(parsePreferenciasHoy(serializarPreferenciasHoy(p))).toEqual(p);
    const otra = quitar(p, "libro:genesis", { ...huellaLibro, capituloId: "c3" }, "2026-11-25T10:00:00Z");
    expect(otra.quitados.map((q) => q.clave)).toEqual(["reto:a", "libro:genesis"]);
    expect(quitadoDe(otra, "libro:genesis")?.huella).toMatchObject({ capituloId: "c3" });
    const vuelta = volverAMostrar(p, "libro:genesis");
    expect(quitadoDe(vuelta, "libro:genesis")).toBeUndefined();
    expect(vuelta.quitados.map((q) => q.clave)).toEqual(["reto:a"]);
  });

  it("una huella que no encaja se lee como null y la entrada sigue quitada", () => {
    expect(parseHuella({ tipo: "libro" })).toBeNull();
    expect(parseHuella({ tipo: "reto", hechos: -1 })).toBeNull();
    expect(parseHuella("x")).toBeNull();
    expect(parseHuella({ tipo: "reto", hechos: 1, episodios: { a: { s: "x", c: 1 }, b: 3 } })).toEqual({ tipo: "reto", hechos: 1, episodios: { a: { s: 0, c: false } }, actualizado: "" });
    const p = parsePreferenciasHoy({ version: 2, quitados: [{ clave: "libro:x", huella: { tipo: "otro" } }, { clave: "libro:x" }, { clave: 4 }, "y"] });
    expect(p.quitados).toEqual([{ clave: "libro:x", huella: null, en: "" }]);
  });
});

describe("fijar arriba", () => {
  const huella: Huella = { tipo: "libro", capituloId: "c2", bloqueId: null, ratio: null, actualizado: "2026-11-24T10:00:00Z" };
  const visiblesEnOrden = ["libro:genesis", "reto:a", "libro:exodo", "reto:b"];

  it("fija y desfija sin repetir", () => {
    let p = fijar(PREFERENCIAS_INICIALES, "reto:a");
    expect(estaFijado(p, "reto:a")).toBe(true);
    expect(fijar(p, "reto:a")).toBe(p);
    expect(p.fijados).toEqual(["reto:a"]);
    p = desfijar(p, "reto:a");
    expect(estaFijado(p, "reto:a")).toBe(false);
    expect(p.fijados).toEqual([]);
    expect(desfijar(p, "reto:a")).toBe(p);
  });

  it("lo fijado va primero, en el orden en que se fijó, y el resto conserva su orden", () => {
    let p = fijar(PREFERENCIAS_INICIALES, "reto:b");
    p = fijar(p, "libro:exodo");
    expect(fijadosPrimero(visiblesEnOrden, p)).toEqual(["reto:b", "libro:exodo", "libro:genesis", "reto:a"]);
    expect(fijadosPrimero(visiblesEnOrden, desfijar(p, "reto:b"))).toEqual(["libro:exodo", "libro:genesis", "reto:a", "reto:b"]);
    expect(fijadosPrimero(["reto:a"], p)).toEqual(["reto:a"]);
  });

  it("sube y baja entre lo fijado sin salirse de los extremos", () => {
    let p = fijar(fijar(fijar(PREFERENCIAS_INICIALES, "reto:b"), "libro:exodo"), "libro:viejo");
    p = moverFijado(["reto:b", "libro:exodo"], p, "libro:exodo", -1);
    expect(p.fijados).toEqual(["libro:exodo", "reto:b", "libro:viejo"]);
    expect(moverFijado(["reto:b", "libro:exodo"], p, "libro:exodo", -1)).toBe(p);
    expect(moverFijado(["reto:b", "libro:exodo"], p, "reto:b", 1)).toBe(p);
  });

  it("quitar algo fijado lo desfija, y fijar algo quitado lo devuelve a Hoy", () => {
    let p = fijar(fijar(PREFERENCIAS_INICIALES, "libro:genesis"), "reto:a");
    p = quitar(p, "libro:genesis", huella, "2026-11-25T09:00:00Z");
    expect(p.fijados).toEqual(["reto:a"]);
    expect(quitadoDe(p, "libro:genesis")).toBeDefined();
    p = fijar(p, "libro:genesis");
    expect(quitadoDe(p, "libro:genesis")).toBeUndefined();
    expect(p.fijados).toEqual(["reto:a", "libro:genesis"]);
  });

  it("los fijados se guardan y se leen en la versión 3", () => {
    const p = fijar(fijar(PREFERENCIAS_INICIALES, "reto:b"), "libro:exodo");
    const texto = serializarPreferenciasHoy(p);
    expect(JSON.parse(texto)).toMatchObject({ version: 3, fijados: ["reto:b", "libro:exodo"] });
    expect(parsePreferenciasHoy(texto)).toEqual(p);
    const sucio = parsePreferenciasHoy({ version: 3, fijados: ["reto:b", 4, "reto:b", "libro:x"], quitados: [{ clave: "libro:x" }] });
    expect(sucio.fijados).toEqual(["reto:b"]);
    expect(parsePreferenciasHoy({ version: 3, fijados: "reto:b" }).fijados).toEqual([]);
  });

  it("migra la versión 2 a la 3 sin perder nada y sin fijados", () => {
    const v2 = {
      version: 2,
      bloques: { orden: ["en-curso", "camino"], ocultos: ["historias"] },
      tarjetas: { orden: ["reto:b", "libro:genesis"] },
      quitados: [{ clave: "libro:genesis", huella, en: "2026-11-25T09:00:00Z" }],
      fijados: ["reto:b"],
    };
    const p = parsePreferenciasHoy(JSON.stringify(v2));
    expect(p).toEqual({ version: 3, bloques: v2.bloques, tarjetas: v2.tarjetas, quitados: v2.quitados, fijados: [] });
    expect(JSON.parse(serializarPreferenciasHoy(p)).version).toBe(3);
  });
});

describe("quitar bloques deslizando y vuelta diaria", () => {
  const HOY = "2026-12-30";
  const MANANA = "2026-12-31";
  const con = (bloques: ListaOrdenada) => ({ ...PREFERENCIAS_INICIALES, bloques });
  const guardarYLeer = (p: ReturnType<typeof con>) => parsePreferenciasHoy(serializarPreferenciasHoy(p));

  it("el Evangelio quitado sigue fuera el mismo día, también al reabrir la app, y vuelve al siguiente", () => {
    const p = guardarYLeer(con(quitarBloque(PREFERENCIAS_INICIALES.bloques, "evangelio", HOY)));
    expect(p.bloques).toEqual({ orden: [], ocultos: ["evangelio"], porDia: { evangelio: HOY } });
    expect(vuelveManana(p.bloques, "evangelio")).toBe(true);
    expect(alCambiarDia(p, HOY)).toBe(p);
    const vuelta = alCambiarDia(p, MANANA);
    expect(visibles(BLOQUES_HOY, vuelta.bloques)).toEqual([...BLOQUES_HOY]);
    expect(vuelta.bloques).toEqual({ orden: [], ocultos: [] });
    expect(alCambiarDia(p, "2027-01-15").bloques.ocultos).toEqual([]);
  });

  it("los demás bloques quitados no vuelven solos", () => {
    let bloques = quitarBloque(PREFERENCIAS_INICIALES.bloques, "historias", HOY);
    bloques = quitarBloque(bloques, "evangelio", HOY);
    expect(vuelveManana(bloques, "historias")).toBe(false);
    expect(alCambiarDia(guardarYLeer(con(bloques)), MANANA).bloques).toEqual({ orden: [], ocultos: ["historias"] });
  });

  it("ocultar el Evangelio con el ojo de Editar Hoy no caduca, ni el que ya venía oculto de antes", () => {
    const conOjo = con(alternarVisible(PREFERENCIAS_INICIALES.bloques, "evangelio"));
    expect(alCambiarDia(conOjo, MANANA)).toBe(conOjo);
    expect(quitarBloque(conOjo.bloques, "evangelio", HOY)).toBe(conOjo.bloques);
    // Quitado deslizando, mostrado y ocultado después con el ojo: manda lo último.
    let lista = quitarBloque(PREFERENCIAS_INICIALES.bloques, "evangelio", HOY);
    lista = alternarVisible(lista, "evangelio");
    expect(lista).toEqual({ orden: [], ocultos: [] });
    lista = alternarVisible(lista, "evangelio");
    expect(alCambiarDia(con(lista), MANANA).bloques.ocultos).toEqual(["evangelio"]);
  });

  it("volver al siguiente día conserva el orden, lo fijado y lo quitado", () => {
    let bloques = mover(BLOQUES_HOY, PREFERENCIAS_INICIALES.bloques, "evangelio", 1);
    const orden = bloques.orden;
    bloques = quitarBloque(bloques, "evangelio", HOY);
    const p = { ...fijar(con(bloques), "reto:a"), quitados: [{ clave: "libro:x", huella: null, en: "" }] };
    const vuelta = alCambiarDia(p, MANANA);
    expect(vuelta.bloques.orden).toEqual(orden);
    expect(vuelta.fijados).toEqual(["reto:a"]);
    expect(vuelta.quitados).toEqual(p.quitados);
  });

  it("una fecha guardada que no vale se descarta y el bloque sigue oculto", () => {
    const p = parsePreferenciasHoy({ version: 3, bloques: { ocultos: ["evangelio"], porDia: { evangelio: "ayer", historias: HOY, camino: 3 } } });
    expect(p.bloques).toEqual({ orden: [], ocultos: ["evangelio"] });
    expect(parsePreferenciasHoy({ version: 3, bloques: { ocultos: ["evangelio"], porDia: [HOY] } }).bloques.ocultos).toEqual(["evangelio"]);
  });

  it("el día es el local, y cambia justo a medianoche", () => {
    expect(diaLocal(new Date(2026, 11, 30, 23, 59, 59))).toBe(HOY);
    expect(diaLocal(new Date(2026, 11, 31, 0, 0, 0))).toBe(MANANA);
    expect(diaLocal(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(msHastaManana(new Date(2026, 11, 31, 23, 59, 0))).toBe(60_000);
  });
});

describe("restaurar tarjetas", () => {
  it("solo se ofrece si hay algo quitado u oculto que exista ahora", () => {
    const limpio = PREFERENCIAS_INICIALES.bloques;
    expect(hayAlgoQuitado(BLOQUES_HOY, limpio, 0)).toBe(false);
    expect(hayAlgoQuitado(BLOQUES_HOY, limpio, 1)).toBe(true);
    expect(hayAlgoQuitado(BLOQUES_HOY, quitarBloque(limpio, "historias", "2026-12-30"), 0)).toBe(true);
    // Con las lecturas apagadas, un Evangelio oculto no cuenta: restaurarlo no enseñaría nada.
    const { disponibles, lista } = bloquesDeHoy(quitarBloque(limpio, "evangelio", "2026-12-30"), false);
    expect(hayAlgoQuitado(disponibles, lista, 0)).toBe(false);
  });

  it("devuelve todo y conserva el orden y lo fijado", () => {
    let p = fijar(PREFERENCIAS_INICIALES, "reto:a");
    p = { ...p, bloques: mover(BLOQUES_HOY, p.bloques, "historias", -1), tarjetas: { orden: ["reto:a", "libro:x"] } };
    const antes = p;
    p = quitar(p, "libro:x", { tipo: "libro", capituloId: "c1", bloqueId: null, ratio: null, actualizado: "" }, "2026-12-30T10:00:00Z");
    p = { ...p, bloques: quitarBloque(alternarVisible(p.bloques, "camino"), "evangelio", "2026-12-30") };
    expect(restaurarHoy(p)).toEqual(antes);
    expect(parsePreferenciasHoy(serializarPreferenciasHoy(restaurarHoy(p)))).toEqual(antes);
  });
});
