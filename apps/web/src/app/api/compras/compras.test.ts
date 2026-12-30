import { readFileSync } from "node:fs";
import { APIException } from "@apple/app-store-server-library";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appleDePrueba, manipular } from "@/test/apple";
import { tablaSuscripciones } from "@/test/tabla-suscripciones";

const doble = vi.hoisted(() => ({ tabla: null as unknown, usuarios: {} as Record<string, { id: string; is_anonymous?: boolean }>, falloCuentas: 0, raiz: null as Buffer | null, api: null as null | Record<string, (id: string) => Promise<string>> }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) => {
        if (doble.falloCuentas) return { data: { user: null }, error: { status: doble.falloCuentas, message: "x" } };
        const user = doble.usuarios[token];
        return user ? { data: { user }, error: null } : { data: { user: null }, error: { status: 403, message: "no" } };
      },
    },
    from: (t: string) => (doble.tabla as { from: (t: string) => unknown }).from(t),
  }),
}));

// La verificación es la de verdad: solo se cambia la raíz de confianza y se apaga la consulta de revocación por red.
vi.mock("@apple/app-store-server-library", async (original) => {
  const real = await original<typeof import("@apple/app-store-server-library")>();
  return {
    ...real,
    SignedDataVerifier: class extends real.SignedDataVerifier {
      constructor(raices: Buffer[], enLinea: boolean, ...resto: [never, string, number?]) {
        super(doble.raiz ? [doble.raiz] : raices, doble.raiz ? false : enLinea, ...resto);
      }
    },
    AppStoreServerAPIClient: class {
      constructor(_c: string, _i: string, _e: string, _b: string, readonly entorno: string) {}
      async getTransactionInfo(id: string) {
        return { signedTransactionInfo: await doble.api![this.entorno]!(id) };
      }
    },
  };
});

const apple = appleDePrueba();
doble.raiz = apple.raiz;

import * as certificados from "@/lib/compras/certificados";
import { crearVerificadores, verificarTransaccion } from "@/lib/compras/apple";
import { POST as notificar } from "./notificaciones/route";
import { POST as verificar } from "./verificar/route";

const ANA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LUIS = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DIA = 86_400_000;
const tabla = tablaSuscripciones();
doble.tabla = tabla;
const ahora = () => Date.now();
const fecha = (ms: number) => new Date(ms).toISOString();

const tx = (extra: Record<string, unknown> = {}) => ({
  bundleId: "tv.audite.app", environment: "Production", productId: "audite.premium.anual", originalTransactionId: "1000", transactionId: "1000",
  appAccountToken: ANA, signedDate: ahora(), purchaseDate: ahora(), expiresDate: ahora() + 365 * DIA, type: "Auto-Renewable Subscription", ...extra,
});
const jws = (extra: Record<string, unknown> = {}) => apple.firmar(tx(extra));

async function enviar(cuerpo: unknown, token: string | null = "ana") {
  const r = await verificar(new Request("http://audite.test/api/compras/verificar", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));
  return { estado: r.status, cuerpo: (await r.json()) as Record<string, unknown> };
}
const comprar = (extra: Record<string, unknown> = {}, token = "ana") => enviar({ signedTransactionInfo: jws(extra) }, token);

function aviso(tipo: string, opciones: { tx?: Record<string, unknown> | null; renovacion?: Record<string, unknown>; subtype?: string; data?: Record<string, unknown>; signedDate?: number } = {}) {
  const entorno = String(opciones.tx?.environment ?? "Production");
  return apple.firmar({
    notificationType: tipo, subtype: opciones.subtype, notificationUUID: "u", version: "2.0", signedDate: opciones.signedDate ?? ahora(),
    data: {
      bundleId: "tv.audite.app", environment: entorno, ...(entorno === "Production" ? { appAppleId: 6833136641 } : {}),
      ...(opciones.tx === null ? {} : { signedTransactionInfo: jws(opciones.tx) }),
      ...(opciones.renovacion ? { signedRenewalInfo: apple.firmar({ environment: entorno, originalTransactionId: "1000", signedDate: ahora(), ...opciones.renovacion }) } : {}),
      ...opciones.data,
    },
  });
}
async function avisar(signedPayload: unknown) {
  const r = await notificar(new Request("http://audite.test/api/compras/notificaciones", { method: "POST", body: JSON.stringify({ signedPayload }) }));
  return { estado: r.status, cuerpo: (await r.json()) as Record<string, unknown> };
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "servicio";
  for (const v of ["APPLE_IAP_KEY_ID", "APPLE_IAP_ISSUER_ID", "APPLE_IAP_PRIVATE_KEY"]) delete process.env[v];
  Object.assign(doble, { usuarios: { ana: { id: ANA }, luis: { id: LUIS }, anonima: { id: ANA, is_anonymous: true } }, falloCuentas: 0, api: null });
  tabla.vaciar();
  tabla.poner(ANA);
  tabla.poner(LUIS);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("certificados de Apple", () => {
  it("los incrustados son los originales", () => {
    for (const g of ["G2", "G3"] as const) {
      const original = readFileSync(`apps/web/src/lib/compras/certs/AppleRootCA-${g}.cer`);
      expect(Buffer.from(certificados[`APPLE_ROOT_CA_${g}`], "base64").equals(original)).toBe(true);
    }
  });

  it("con las raíces de Apple, la cadena de prueba no vale", async () => {
    const guardada = doble.raiz;
    doble.raiz = null;
    const deApple = crearVerificadores(certificados.certificadosApple(), false);
    doble.raiz = guardada;
    await expect(verificarTransaccion(jws(), deApple)).rejects.toMatchObject({ codigo: "firma" });
  });
});

describe("POST /api/compras/verificar", () => {
  it("compra en Production: activa la cuenta", async () => {
    const expiresDate = ahora() + 365 * DIA;
    const r = await comprar({ expiresDate });
    expect(r).toEqual({ estado: 200, cuerpo: { activo: true, estado: "active", producto: "audite.premium.anual", expira: fecha(expiresDate), entorno: "Production" } });
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", source: "apple", original_transaction_id: "1000", latest_transaction_id: "1000", revoked_at: null });
  });

  it("Sandbox y prueba gratuita también activan", async () => {
    expect((await comprar({ environment: "Sandbox", expiresDate: ahora() + 7 * DIA, offerType: 1, offerDiscountType: "FREE_TRIAL", price: 0 })).cuerpo).toMatchObject({ activo: true, entorno: "Sandbox" });
  });

  it("sin fila previa la crea", async () => {
    tabla.vaciar();
    expect((await comprar()).estado).toBe(200);
    expect(tabla.fila(ANA)?.status).toBe("active");
  });

  it("la renovación alarga y repetirla no escribe nada", async () => {
    await comprar({ expiresDate: ahora() + DIA });
    const renovada = { signedTransactionInfo: jws({ transactionId: "1001", expiresDate: ahora() + 30 * DIA }) };
    await enviar(renovada);
    const { escrituras } = tabla.control;
    const guardada = { ...tabla.fila(ANA) };
    expect((await enviar(renovada)).cuerpo.activo).toBe(true);
    expect(tabla.control.escrituras).toBe(escrituras);
    expect(tabla.fila(ANA)).toEqual(guardada);
    // Y la transacción del periodo anterior no la acorta.
    expect((await comprar({ expiresDate: ahora() - DIA })).cuerpo).toMatchObject({ activo: true, expira: guardada.expires_at });
  });

  it("sin Bearer, con un token que no vale o con cuenta anónima: 401", async () => {
    expect((await enviar({ signedTransactionInfo: jws() }, null)).estado).toBe(401);
    expect((await comprar({}, "falso")).estado).toBe(401);
    expect((await comprar({}, "anonima")).estado).toBe(401);
    expect(tabla.control.escrituras).toBe(0);
  });

  it("si el servicio de cuentas o la base de datos fallan: 503, para que la app reintente", async () => {
    doble.falloCuentas = 500;
    expect((await comprar()).estado).toBe(503);
    doble.falloCuentas = 0;
    tabla.control.fallo = true;
    expect((await comprar()).estado).toBe(503);
  });

  it("JWS manipulado, de otra cadena o basura: 400 y nada escrito", async () => {
    const bueno = jws({ expiresDate: ahora() - DIA });
    expect((await enviar({ signedTransactionInfo: bueno })).estado).toBe(200);
    tabla.poner(ANA);
    tabla.control.escrituras = 0;
    const malos = [manipular(bueno, { expiresDate: ahora() + 999 * DIA }), appleDePrueba().firmar(tx()), "a.b.c", "nada"];
    for (const malo of malos) expect(await enviar({ signedTransactionInfo: malo })).toEqual({ estado: 400, cuerpo: { error: "firma" } });
    // Los entornos sin firma de Xcode no se aceptan.
    for (const environment of ["Xcode", "LocalTesting"]) expect((await comprar({ environment })).estado).toBe(400);
    expect(tabla.control.escrituras).toBe(0);
  });

  it("otra app u otro producto: 400", async () => {
    expect((await comprar({ bundleId: "com.otra.app" })).cuerpo).toEqual({ error: "app" });
    expect((await comprar({ productId: "audite.premium.gratis" })).cuerpo).toEqual({ error: "producto" });
    expect(tabla.fila(ANA)?.status).toBe("none");
  });

  it("peticiones mal formadas: 400", async () => {
    for (const cuerpo of ["{", "null", {}, { signedTransactionInfo: 5 }, { transactionId: "../../x" }, { signedTransactionInfo: "a".repeat(20_001) }]) expect((await enviar(cuerpo)).estado, JSON.stringify(cuerpo).slice(0, 40)).toBe(400);
  });

  it("compra firmada para otra cuenta: 403; en mayúsculas es la misma", async () => {
    expect(await comprar({}, "luis")).toEqual({ estado: 403, cuerpo: { error: "otra-cuenta" } });
    expect(tabla.fila(LUIS)?.status).toBe("none");
    expect((await comprar({ appAccountToken: ANA.toUpperCase() })).estado).toBe(200);
  });

  it("suscripción que ya abre otra cuenta: 409, también si las dos llegan a la vez", async () => {
    await comprar({ appAccountToken: undefined });
    expect((await comprar({ appAccountToken: undefined }, "luis")).estado).toBe(409);
    expect(tabla.fila(LUIS)?.status).toBe("none");
    tabla.vaciar();
    tabla.poner(LUIS);
    tabla.poner(ANA);
    tabla.control.antesDeEscribir = () => tabla.poner(ANA, { status: "active", source: "apple", original_transaction_id: "1000", expires_at: fecha(ahora() + DIA) });
    expect((await comprar({ appAccountToken: undefined }, "luis")).estado).toBe(409);
    expect(tabla.fila(LUIS)?.status).toBe("none");
  });

  it("caducada o revocada: 200 sin acceso", async () => {
    expect((await comprar({ expiresDate: ahora() - 1000 })).cuerpo).toMatchObject({ activo: false, estado: "inactive" });
    tabla.poner(ANA);
    expect((await comprar({ revocationDate: ahora() - 1000 })).cuerpo).toMatchObject({ activo: false, estado: "inactive" });
    expect(tabla.fila(ANA)?.revoked_at).not.toBeNull();
  });

  it("un JWS firmado antes del reembolso no devuelve el acceso; una compra posterior, sí", async () => {
    const antiguo = jws({ signedDate: ahora() - 2 * 3_600_000 });
    await enviar({ signedTransactionInfo: antiguo });
    await avisar(aviso("REFUND", { tx: { revocationDate: ahora() - 3_600_000 } }));
    expect((await enviar({ signedTransactionInfo: antiguo })).cuerpo.activo).toBe(false);
    expect((await comprar({ transactionId: "1002", expiresDate: ahora() + 30 * DIA })).cuerpo.activo).toBe(true);
  });

  it("una suscripción de Sandbox o caducada no pisa la de Production vigente", async () => {
    await comprar();
    const guardada = { ...tabla.fila(ANA) };
    await comprar({ originalTransactionId: "9", transactionId: "9", environment: "Sandbox", expiresDate: ahora() + 900 * DIA });
    expect((await comprar({ originalTransactionId: "8", transactionId: "8", expiresDate: ahora() - DIA })).cuerpo.activo).toBe(true);
    expect(tabla.fila(ANA)).toEqual(guardada);
  });

  it("la concesión manual no se pierde nunca, y la suscripción queda reservada para esa cuenta", async () => {
    for (const source of ["concesion_manual", null]) {
      tabla.poner(ANA, { status: "active", source });
      for (const extra of [{ expiresDate: ahora() - DIA }, { revocationDate: ahora() - DIA }, {}]) expect((await comprar(extra)).cuerpo).toMatchObject({ activo: true, expira: null });
      expect(tabla.fila(ANA)).toMatchObject({ status: "active", source, expires_at: null, revoked_at: null, original_transaction_id: "1000" });
    }
    expect((await comprar({ appAccountToken: undefined }, "luis")).estado).toBe(409);
  });

  it("si un reembolso entra entre la lectura y la escritura, gana el reembolso", async () => {
    await comprar({ expiresDate: ahora() + DIA, signedDate: ahora() - 10_000 });
    tabla.control.antesDeEscribir = () => Object.assign(tabla.fila(ANA)!, { status: "inactive", revoked_at: fecha(ahora()), updated_at: "otro" });
    expect((await comprar({ expiresDate: ahora() + 2 * DIA, signedDate: ahora() - 5000 })).cuerpo.activo).toBe(false);
  });

  describe("por identificador", () => {
    const configurar = (production: (id: string) => Promise<string>, sandbox: (id: string) => Promise<string>) => {
      Object.assign(process.env, { APPLE_IAP_KEY_ID: "k", APPLE_IAP_ISSUER_ID: "i", APPLE_IAP_PRIVATE_KEY: "p" });
      doble.api = { Production: production, Sandbox: sandbox };
    };
    const no = (estado: number) => async () => Promise.reject(new APIException(estado));

    it("sin las variables de Apple: 503", async () => {
      expect(await enviar({ transactionId: "1000" })).toEqual({ estado: 503, cuerpo: { error: "sin-config" } });
    });

    it("404 en Production: prueba Sandbox y verifica lo que devuelve", async () => {
      configurar(no(404), async () => jws({ environment: "Sandbox" }));
      expect((await enviar({ transactionId: "1000" })).cuerpo).toMatchObject({ activo: true, entorno: "Sandbox" });
    });

    it("distingue la que no existe del fallo de Apple", async () => {
      configurar(no(404), no(404));
      expect((await enviar({ transactionId: "1000" })).estado).toBe(404);
      configurar(no(500), no(404));
      expect((await enviar({ transactionId: "1000" })).estado).toBe(503);
    });

    it("un número sin cuenta firmada no prueba que la compra sea suya", async () => {
      configurar(async () => jws({ appAccountToken: undefined }), no(404));
      expect((await enviar({ transactionId: "1000" }, "luis")).estado).toBe(403);
      expect(tabla.fila(LUIS)?.status).toBe("none");
    });

    it("un JWS de hace días se vuelve a consultar; si Apple no responde, vale el recibido", async () => {
      const viejo = { signedTransactionInfo: jws({ signedDate: ahora() - 3 * DIA }) };
      configurar(async () => jws({ revocationDate: ahora() - DIA }), no(404));
      expect((await enviar(viejo)).cuerpo.activo).toBe(false);
      tabla.poner(ANA);
      configurar(no(500), no(500));
      expect((await enviar(viejo)).cuerpo.activo).toBe(true);
    });
  });
});

describe("POST /api/compras/notificaciones", () => {
  it("TEST, en Production y en Sandbox (sin appAppleId)", async () => {
    expect(await avisar(aviso("TEST", { tx: null }))).toEqual({ estado: 200, cuerpo: { ok: true, tipo: "TEST" } });
    expect((await avisar(aviso("TEST", { tx: null, data: { environment: "Sandbox", appAppleId: undefined } }))).estado).toBe(200);
  });

  it("firma inválida, otra app o cuerpo vacío: 400 y nada escrito", async () => {
    const bueno = aviso("SUBSCRIBED");
    for (const malo of [manipular(bueno, { notificationType: "TEST" }), appleDePrueba().firmar({ notificationType: "TEST" }), "x", "", null]) expect((await avisar(malo)).estado).toBe(400);
    expect((await avisar(aviso("SUBSCRIBED", { data: { bundleId: "com.otra" } }))).estado).toBe(400);
    expect((await avisar(aviso("SUBSCRIBED", { data: { appAppleId: 1 } }))).estado).toBe(400);
    // El aviso está bien firmado, pero la transacción de dentro no.
    expect((await avisar(aviso("SUBSCRIBED", { data: { signedTransactionInfo: manipular(jws(), { expiresDate: 9e15 }) } }))).estado).toBe(400);
    expect(tabla.control.escrituras).toBe(0);
  });

  it("SUBSCRIBED activa por la cuenta de la compra y DID_RENEW alarga por la suscripción", async () => {
    await avisar(aviso("SUBSCRIBED", { tx: { expiresDate: ahora() + 7 * DIA }, renovacion: { autoRenewStatus: 1 } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", source: "apple", auto_renew_status: true });
    const expiresDate = ahora() + 365 * DIA;
    const renovado = aviso("DID_RENEW", { tx: { transactionId: "1001", appAccountToken: undefined, expiresDate } });
    await avisar(renovado);
    expect(tabla.fila(ANA)).toMatchObject({ latest_transaction_id: "1001", expires_at: fecha(expiresDate) });
    const { escrituras } = tabla.control;
    expect((await avisar(renovado)).estado).toBe(200);
    expect(tabla.control.escrituras).toBe(escrituras);
  });

  it("sin usuario, sin efecto en el acceso o de otro producto: 200 ignorada", async () => {
    const ignorada = { estado: 200, cuerpo: { ok: true, ignorada: true } };
    for (const appAccountToken of ["cccccccc-cccc-4ccc-8ccc-cccccccccccc", "no-es-uuid", undefined]) expect(await avisar(aviso("SUBSCRIBED", { tx: { appAccountToken } }))).toEqual(ignorada);
    expect(await avisar(aviso("PRICE_INCREASE"))).toEqual(ignorada);
    expect(await avisar(aviso("SUBSCRIBED", { tx: { productId: "otro" } }))).toEqual(ignorada);
    tabla.poner(LUIS, { original_transaction_id: "1000" });
    expect(await avisar(aviso("SUBSCRIBED"))).toEqual(ignorada);
    expect(tabla.control.escrituras).toBe(0);
  });

  it("si la base de datos falla: 503, para que Apple reintente", async () => {
    tabla.control.fallo = true;
    expect((await avisar(aviso("DID_RENEW"))).estado).toBe(503);
  });

  it("cancelar la renovación no quita lo ya pagado", async () => {
    await comprar();
    await avisar(aviso("DID_CHANGE_RENEWAL_STATUS", { subtype: "AUTO_RENEW_DISABLED", tx: { expiresDate: Date.parse(String(tabla.fila(ANA)!.expires_at)) }, renovacion: { autoRenewStatus: 0 } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", auto_renew_status: false });
    await avisar(aviso("DID_CHANGE_RENEWAL_PREF", { subtype: "UPGRADE", tx: { transactionId: "1005", productId: "audite.premium.mensual", expiresDate: ahora() + 400 * DIA } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", product_id: "audite.premium.mensual" });
  });

  it("fallo de cobro con gracia mantiene el acceso, verificar no lo corta y GRACE_PERIOD_EXPIRED sí", async () => {
    const expiresDate = ahora() - 1000;
    await comprar({ expiresDate: ahora() + 1000 });
    const gracia = ahora() + 16 * DIA;
    await avisar(aviso("DID_FAIL_TO_RENEW", { subtype: "GRACE_PERIOD", tx: { expiresDate }, renovacion: { autoRenewStatus: 1, gracePeriodExpiresDate: gracia } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", expires_at: fecha(gracia) });
    expect((await comprar({ expiresDate })).cuerpo).toMatchObject({ activo: true, expira: fecha(gracia) });
    await avisar(aviso("GRACE_PERIOD_EXPIRED", { tx: { expiresDate } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "inactive", expires_at: fecha(expiresDate) });
  });

  it("fallo de cobro sin gracia: se respeta la caducidad", async () => {
    await avisar(aviso("DID_FAIL_TO_RENEW", { tx: { expiresDate: ahora() - 1000 }, renovacion: { autoRenewStatus: 1, gracePeriodExpiresDate: ahora() + DIA } }));
    expect(tabla.fila(ANA)?.status).toBe("inactive");
  });

  it("EXPIRED, REFUND y REVOKE quitan el acceso; REFUND_REVERSED lo devuelve", async () => {
    await comprar();
    await avisar(aviso("EXPIRED", { tx: { expiresDate: ahora() - 1000 } }));
    // La transacción que se guardó caducaba más tarde, pero es la misma: Apple manda.
    expect(tabla.fila(ANA)?.status).toBe("inactive");
    for (const tipo of ["REFUND", "REVOKE"]) {
      tabla.poner(ANA);
      await comprar({ signedDate: ahora() - 10_000 });
      await avisar(aviso(tipo, { signedDate: ahora() - 5000 }));
      expect(tabla.fila(ANA), tipo).toMatchObject({ status: "inactive" });
      expect(tabla.fila(ANA)?.revoked_at).not.toBeNull();
    }
    await avisar(aviso("REFUND_REVERSED"));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", revoked_at: null });
  });

  it("un aviso atrasado de un periodo anterior no quita el actual", async () => {
    await comprar({ transactionId: "1001" });
    for (const tipo of ["EXPIRED", "REFUND"]) await avisar(aviso(tipo, { tx: { transactionId: "1000", expiresDate: ahora() - DIA } }));
    expect(tabla.fila(ANA)).toMatchObject({ status: "active", latest_transaction_id: "1001" });
  });

  it("ningún aviso degrada una concesión manual", async () => {
    tabla.poner(ANA, { status: "active", source: "concesion_manual" });
    for (const tipo of ["SUBSCRIBED", "EXPIRED", "GRACE_PERIOD_EXPIRED", "REFUND", "REVOKE", "DID_FAIL_TO_RENEW"]) {
      expect((await avisar(aviso(tipo, { tx: { expiresDate: ahora() - DIA } }))).estado).toBe(200);
      expect(tabla.fila(ANA), tipo).toMatchObject({ status: "active", source: "concesion_manual", expires_at: null, revoked_at: null });
    }
  });
});
