import { beforeEach, describe, expect, it, vi } from "vitest";

const iap = vi.hoisted(() => ({
  initConnection: vi.fn(async () => true),
  fetchProducts: vi.fn(),
  finishTransaction: vi.fn(async () => undefined),
  getAvailablePurchases: vi.fn(),
  isEligibleForIntroOfferIOS: vi.fn(async () => true),
  requestPurchase: vi.fn(),
  restorePurchases: vi.fn(async () => undefined),
  purchaseUpdatedListener: vi.fn(),
  purchaseErrorListener: vi.fn(),
}));
vi.mock("expo-iap", () => iap);

import { emitirCompra, escucharCompras, eventoDeErrorTienda, type EventoCompra } from "./eventos";
import { crearProcesador, type Transaccion } from "./proceso";
import { verificarEnServidor, type Verificacion } from "./servidor";
import { comprar, escuchar, leerTienda, restaurar } from "./storekit-nativo";
import { textoDeEvento, textoDeRestauracion } from "./textos";

const USUARIO = "11111111-1111-4111-8111-111111111111";
const compraIos = (extra: Record<string, unknown> = {}) => ({ id: "200", transactionId: "200", productId: "audite.premium.anual", purchaseState: "purchased", purchaseToken: "jws.de.apple", environmentIOS: "Sandbox", ...extra });
const ACTIVA: Verificacion = { ok: true, activo: true, producto: "audite.premium.anual" };

function montar(respuesta: Verificacion | (() => Promise<Verificacion>)) {
  const pasos: string[] = [];
  const eventos: EventoCompra[] = [];
  const verificar = vi.fn(async () => {
    pasos.push("verificar");
    return typeof respuesta === "function" ? respuesta() : respuesta;
  });
  iap.finishTransaction.mockImplementation(async () => {
    pasos.push("finalizar");
    return undefined;
  });
  return { pasos, eventos, verificar, ...crearProcesador({ verificar, emitir: (e) => eventos.push(e) }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  iap.requestPurchase.mockResolvedValue(compraIos());
  iap.getAvailablePurchases.mockResolvedValue([compraIos()]);
});

describe("comprar", () => {
  it("firma la compra con la cuenta y no la termina antes de verificar", async () => {
    const [compra] = await comprar("audite.premium.anual", USUARIO);
    expect(iap.requestPurchase).toHaveBeenCalledWith(expect.objectContaining({ type: "subs", request: expect.objectContaining({ apple: { sku: "audite.premium.anual", appAccountToken: USUARIO } }) }));
    expect(iap.finishTransaction).not.toHaveBeenCalled();
    const m = montar(ACTIVA);
    await m.procesar(compra!);
    expect(m.verificar).toHaveBeenCalledWith({ jws: "jws.de.apple", transactionId: "200", entorno: "Sandbox" });
    expect(m.pasos).toEqual(["verificar", "finalizar"]);
    expect(iap.finishTransaction).toHaveBeenCalledWith({ purchase: compraIos(), isConsumable: false });
    expect(m.eventos).toEqual([{ tipo: "verificada", activo: true, producto: "audite.premium.anual" }]);
  });

  it("sin cuenta no abre la hoja de Apple", async () => {
    expect(await comprar("audite.premium.anual", "")).toEqual([]);
    expect(iap.requestPurchase).not.toHaveBeenCalled();
  });

  it("si el servidor no confirma, la transacción queda abierta", async () => {
    for (const error of ["red", "servidor", "sin-sesion", "otra-cuenta", "rechazada"] as const) {
      const m = montar({ ok: false, error });
      const [compra] = await comprar("audite.premium.anual", USUARIO);
      await m.procesar(compra!);
      expect(m.pasos, error).toEqual(["verificar"]);
      expect(m.eventos).toEqual([{ tipo: "error", error }]);
    }
  });

  it("pendiente de aprobación: ni se verifica ni se termina", async () => {
    iap.requestPurchase.mockResolvedValue(compraIos({ purchaseState: "pending" }));
    const m = montar(ACTIVA);
    await m.procesar((await comprar("audite.premium.anual", USUARIO))[0]!);
    expect(m.pasos).toEqual([]);
    expect(m.eventos).toEqual([{ tipo: "pendiente" }]);
  });

  it("la misma compra por dos caminos a la vez se envía una sola vez, y después se puede repetir", async () => {
    let soltar = (_: Verificacion) => {};
    const m = montar(() => new Promise<Verificacion>((r) => (soltar = r)));
    const [compra] = await comprar("audite.premium.anual", USUARIO);
    const dos = Promise.all([m.procesar(compra!), m.procesar(compra!)]);
    await vi.waitFor(() => expect(m.verificar).toHaveBeenCalled());
    soltar(ACTIVA);
    await dos;
    expect(m.pasos).toEqual(["verificar", "finalizar"]);
    void m.procesar(compra!);
    await vi.waitFor(() => expect(m.verificar).toHaveBeenCalledTimes(2));
  });

  it("un producto ajeno se ignora, y un fallo al terminar no quita el acceso", async () => {
    const m = montar(ACTIVA);
    const compra: Transaccion = { productId: "otro", transactionId: "1", jws: "a.b.c", entorno: null, pendiente: false, finalizar: async () => Promise.reject(new Error("StoreKit")) };
    expect(await m.procesar(compra)).toBeNull();
    expect(m.verificar).not.toHaveBeenCalled();
    expect(await m.procesar({ ...compra, productId: "audite.premium.mensual" })).toEqual(ACTIVA);
  });
});

describe("listener de StoreKit", () => {
  it("escucha antes de conectar, entrega el JWS y deja de escuchar", () => {
    const orden: string[] = [];
    const quitar = vi.fn();
    iap.purchaseUpdatedListener.mockImplementation((f: (c: unknown) => void) => (orden.push("compras"), f(compraIos()), { remove: quitar }));
    iap.purchaseErrorListener.mockImplementation(() => (orden.push("errores"), { remove: quitar }));
    iap.initConnection.mockImplementation(async () => (orden.push("conectar"), true));
    const recibidas: Transaccion[] = [];
    const dejar = escuchar((c) => recibidas.push(c), () => undefined);
    expect(orden).toEqual(["compras", "errores", "conectar"]);
    expect(recibidas[0]).toMatchObject({ jws: "jws.de.apple", transactionId: "200", pendiente: false });
    expect(iap.finishTransaction).not.toHaveBeenCalled();
    dejar();
    expect(quitar).toHaveBeenCalledTimes(2);
  });

  it("traduce los errores de la tienda", () => {
    expect(eventoDeErrorTienda({ code: "user-cancelled" })).toEqual({ tipo: "cancelada" });
    expect(eventoDeErrorTienda({ code: "deferred-payment" })).toEqual({ tipo: "pendiente" });
    expect(eventoDeErrorTienda({ code: "network-error" })).toEqual({ tipo: "error", error: "red" });
    expect(eventoDeErrorTienda(new Error("x"))).toEqual({ tipo: "error", error: "tienda" });
  });

  it("el bus avisa a quien escucha y a nadie más", () => {
    const oyente = vi.fn();
    const dejar = escucharCompras(oyente);
    emitirCompra({ tipo: "cancelada" });
    dejar();
    emitirCompra({ tipo: "pendiente" });
    expect(oyente).toHaveBeenCalledExactlyOnceWith({ tipo: "cancelada" });
  });
});

describe("restaurar", () => {
  it("restaurada: sincroniza, verifica y termina", async () => {
    const m = montar(ACTIVA);
    expect(await m.restaurar(true, restaurar)).toEqual({ tipo: "restaurada" });
    expect(iap.restorePurchases).toHaveBeenCalledOnce();
    expect(m.pasos).toEqual(["verificar", "finalizar"]);
  });

  it("sin compras, o con una que Apple ya no da por activa, lo dice", async () => {
    iap.getAvailablePurchases.mockResolvedValue([]);
    expect(await montar(ACTIVA).restaurar(true, restaurar)).toEqual({ tipo: "sin-compras" });
    iap.getAvailablePurchases.mockResolvedValue([compraIos()]);
    expect(await montar({ ok: true, activo: false, producto: null }).restaurar(true, restaurar)).toEqual({ tipo: "sin-compras" });
  });

  it("sin sesión no molesta al App Store", async () => {
    expect(await montar(ACTIVA).restaurar(false, restaurar)).toEqual({ tipo: "error", error: "sin-sesion" });
    expect(iap.restorePurchases).not.toHaveBeenCalled();
  });

  it("un error de verificación o de la tienda no se disfraza de «sin compras»", async () => {
    const m = montar({ ok: false, error: "otra-cuenta" });
    expect(await m.restaurar(true, restaurar)).toEqual({ tipo: "error", error: "otra-cuenta" });
    expect(m.pasos).toEqual(["verificar"]);
    iap.restorePurchases.mockRejectedValueOnce(new Error("App Store"));
    expect(await montar(ACTIVA).restaurar(true, restaurar)).toEqual({ tipo: "error", error: "tienda" });
    iap.restorePurchases.mockRejectedValueOnce({ code: "user-cancelled" });
    expect(await montar(ACTIVA).restaurar(true, restaurar)).toEqual({ tipo: "cancelada" });
  });
});

describe("servidor", () => {
  const peticion = { jws: "a.b.c", transactionId: "200", entorno: "Production" as const };
  const con = (status: number, cuerpo: unknown = {}) => vi.fn(async (_url: string, _init: { headers: Record<string, string>; body: string }) => ({ status, json: async () => cuerpo }));

  it("envía el JWS con el token de la cuenta", async () => {
    const fetch = con(200, { activo: true, producto: "audite.premium.anual" });
    expect(await verificarEnServidor(peticion, { base: "https://audite.tv", token: "tok", fetch })).toEqual(ACTIVA);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://audite.tv/api/compras/verificar");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ signedTransactionInfo: "a.b.c", transactionId: "200", entorno: "Production" });
  });

  it("cada negativa tiene su motivo y ninguna cuenta como compra válida", async () => {
    for (const [estado, error] of [[401, "sin-sesion"], [403, "otra-cuenta"], [409, "otra-cuenta"], [400, "rechazada"], [404, "rechazada"], [500, "servidor"], [503, "servidor"]] as const) {
      expect(await verificarEnServidor(peticion, { base: "", token: "tok", fetch: con(estado) })).toEqual({ ok: false, error });
    }
    expect(await verificarEnServidor(peticion, { base: "", token: "tok", fetch: con(200, "<html>") })).toEqual({ ok: false, error: "servidor" });
    expect(await verificarEnServidor(peticion, { base: "", token: "tok", fetch: async () => Promise.reject(new Error("sin red")) })).toEqual({ ok: false, error: "red" });
    const fetch = con(200);
    expect(await verificarEnServidor(peticion, { base: "", token: null, fetch })).toEqual({ ok: false, error: "sin-sesion" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("oferta y mensajes", () => {
  const producto = { id: "audite.premium.anual", platform: "ios", type: "subs", displayPrice: "8,00 €", subscriptionGroupIdIOS: "g", subscriptionOffers: [{ type: "introductory", paymentMode: "free-trial", period: { unit: "week", value: 1 }, periodCount: 1 }] };

  it("solo promete la prueba a quien todavía la tiene", async () => {
    iap.fetchProducts.mockResolvedValue([producto]);
    expect((await leerTienda(["audite.premium.anual"]))?.[0]?.prueba).toEqual({ modo: "free-trial", unidad: "week", valor: 1 });
    iap.isEligibleForIntroOfferIOS.mockResolvedValueOnce(false);
    expect((await leerTienda(["audite.premium.anual"]))?.[0]).toMatchObject({ displayPrice: "8,00 €", prueba: null });
  });

  it("hay un texto distinto para cada final", () => {
    for (const lang of ["es", "en"] as const) {
      const eventos: EventoCompra[] = [{ tipo: "verificada", activo: true, producto: null }, { tipo: "verificada", activo: false, producto: null }, { tipo: "cancelada" }, { tipo: "pendiente" }, ...(["sin-sesion", "otra-cuenta", "rechazada", "red", "servidor", "tienda"] as const).map((error) => ({ tipo: "error" as const, error }))];
      const textos = eventos.map((e) => textoDeEvento(e, lang));
      expect(new Set(textos).size).toBe(textos.length);
      expect(textos.every(Boolean)).toBe(true);
      expect(textoDeRestauracion({ tipo: "restaurada" }, lang)).not.toBe(textoDeRestauracion({ tipo: "sin-compras" }, lang));
    }
  });
});
