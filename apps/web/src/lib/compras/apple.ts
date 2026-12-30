/**
 * Verificación de lo que firma Apple (StoreKit 2, App Store Server API y notificaciones V2). SOLO SERVIDOR.
 * Aquí no se toca la base de datos: se entra con un JWS y se sale con datos comprobados o con un ErrorApple.
 */
import "server-only";
import {
  APIException,
  AppStoreServerAPIClient,
  Environment,
  SignedDataVerifier,
  VerificationException,
  VerificationStatus,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
} from "@apple/app-store-server-library";
import { certificadosApple } from "./certificados";

export const BUNDLE_ID = "tv.audite.app";
export const APPLE_APP_ID = 6833136641;
export const PRODUCTOS_APPLE: readonly string[] = ["audite.premium.mensual", "audite.premium.anual"];

export type Entorno = "Production" | "Sandbox";

/**
 * - `firma`: el JWS no lo firmó Apple o está manipulado.
 * - `app`: es de otra app.
 * - `producto`: es de otro producto, o le faltan los identificadores.
 * - `no-encontrada`: Apple no conoce esa transacción.
 * - `sin-config`: faltan las variables APPLE_IAP_*.
 * - `no-disponible`: no se ha podido comprobar ahora; se arregla reintentando.
 */
export type CodigoErrorApple = "firma" | "app" | "producto" | "no-encontrada" | "sin-config" | "no-disponible";

export class ErrorApple extends Error {
  constructor(readonly codigo: CodigoErrorApple) {
    super(codigo);
    this.name = "ErrorApple";
  }
}

/** Transacción con firma, app y producto comprobados. Fechas en milisegundos. */
export type TransaccionApple = {
  original: string;
  id: string;
  producto: string;
  entorno: Entorno;
  expira: number | null;
  revocada: number | null;
  firmada: number;
  /** `appAccountToken` en minúsculas: el usuario de Supabase con el que se compró. */
  cuenta: string | null;
};

export type NotificacionApple = {
  tipo: string;
  subtipo: string | null;
  firmada: number;
  /** Null si el aviso no trae transacción, o si es de un producto que no es Audite Premium. */
  transaccion: TransaccionApple | null;
  autoRenovar: boolean | null;
  /** Fin del periodo de gracia, si Apple lo ha concedido. */
  gracia: number | null;
};

type Verificador = Pick<SignedDataVerifier, "verifyAndDecodeTransaction" | "verifyAndDecodeRenewalInfo" | "verifyAndDecodeNotification">;
export type Verificadores = Record<Entorno, Verificador>;
type ClienteApi = { getTransactionInfo(id: string): Promise<{ signedTransactionInfo?: string }> };
export type ClientesApi = Record<Entorno, ClienteApi>;

export function crearVerificadores(raices: Buffer[], comprobarEnLinea: boolean): Verificadores {
  return {
    Production: new SignedDataVerifier(raices, comprobarEnLinea, Environment.PRODUCTION, BUNDLE_ID, APPLE_APP_ID),
    Sandbox: new SignedDataVerifier(raices, comprobarEnLinea, Environment.SANDBOX, BUNDLE_ID),
  };
}

let verificadores: Verificadores | null = null;

/** Los de Apple, con comprobación de revocación (OCSP). Se reutilizan: guardan en caché las cadenas ya comprobadas. */
export function verificadoresApple(): Verificadores {
  verificadores ??= crearVerificadores(certificadosApple(), true);
  return verificadores;
}

/** Null si falta alguna de las variables APPLE_IAP_*. */
export function clientesApi(): ClientesApi | null {
  const id = process.env.APPLE_IAP_KEY_ID?.trim();
  const emisor = process.env.APPLE_IAP_ISSUER_ID?.trim();
  // En Vercel la clave suele llegar con los saltos de línea escritos como \n.
  const clave = process.env.APPLE_IAP_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!id || !emisor || !clave) return null;
  return {
    Production: new AppStoreServerAPIClient(clave, id, emisor, BUNDLE_ID, Environment.PRODUCTION),
    Sandbox: new AppStoreServerAPIClient(clave, id, emisor, BUNDLE_ID, Environment.SANDBOX),
  };
}

function errorDeVerificacion(error: unknown): ErrorApple {
  if (!(error instanceof VerificationException)) return new ErrorApple("firma");
  if (error.status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) return new ErrorApple("no-disponible");
  return new ErrorApple(error.status === VerificationStatus.INVALID_APP_IDENTIFIER ? "app" : "firma");
}

/**
 * Production y, si el dato es de otro entorno, Sandbox. Las notificaciones de Sandbox no traen `appAppleId`, así que
 * el verificador de Production las rechaza por app y no por entorno: también entonces hay que probar Sandbox.
 */
async function enSuEntorno<T>(origen: Verificadores, leer: (verificador: Verificador) => Promise<T>): Promise<{ dato: T; entorno: Entorno }> {
  try {
    return { dato: await leer(origen.Production), entorno: "Production" };
  } catch (error) {
    const estado = error instanceof VerificationException ? error.status : null;
    if (estado !== VerificationStatus.INVALID_ENVIRONMENT && estado !== VerificationStatus.INVALID_APP_IDENTIFIER) throw errorDeVerificacion(error);
    try {
      return { dato: await leer(origen.Sandbox), entorno: "Sandbox" };
    } catch (segundo) {
      const deOtroEntorno = segundo instanceof VerificationException && segundo.status === VerificationStatus.INVALID_ENVIRONMENT;
      throw errorDeVerificacion(deOtroEntorno ? error : segundo);
    }
  }
}

function comoTransaccion(dato: JWSTransactionDecodedPayload, entorno: Entorno): TransaccionApple {
  const { originalTransactionId, transactionId, productId } = dato;
  if (dato.bundleId !== BUNDLE_ID) throw new ErrorApple("app");
  if (!originalTransactionId || !transactionId || !productId || !PRODUCTOS_APPLE.includes(productId)) throw new ErrorApple("producto");
  return {
    original: originalTransactionId,
    id: transactionId,
    producto: productId,
    entorno,
    expira: dato.expiresDate ?? null,
    revocada: dato.revocationDate ?? null,
    firmada: dato.signedDate ?? 0,
    cuenta: dato.appAccountToken?.toLowerCase() || null,
  };
}

export async function verificarTransaccion(jws: string, origen: Verificadores = verificadoresApple()): Promise<TransaccionApple> {
  const { dato, entorno } = await enSuEntorno(origen, (v) => v.verifyAndDecodeTransaction(jws));
  return comoTransaccion(dato, entorno);
}

/** Pide la transacción a Apple por su identificador y verifica el JWS que devuelve. */
export async function consultarTransaccion(id: string, preferido: Entorno = "Production", clientes: ClientesApi | null = clientesApi(), origen: Verificadores = verificadoresApple()): Promise<TransaccionApple> {
  if (!clientes) throw new ErrorApple("sin-config");
  const orden: Entorno[] = preferido === "Sandbox" ? ["Sandbox", "Production"] : ["Production", "Sandbox"];
  let noEncontrada = true;
  for (const entorno of orden) {
    let firmada: string | undefined;
    try {
      firmada = (await clientes[entorno].getTransactionInfo(id)).signedTransactionInfo;
    } catch (error) {
      // 404: no es de este entorno. Cualquier otro fallo no dice nada de la transacción.
      if (!(error instanceof APIException && error.httpStatusCode === 404)) noEncontrada = false;
      continue;
    }
    if (firmada) return verificarTransaccion(firmada, origen);
  }
  throw new ErrorApple(noEncontrada ? "no-encontrada" : "no-disponible");
}

export async function verificarNotificacion(signedPayload: string, origen: Verificadores = verificadoresApple()): Promise<NotificacionApple> {
  const { dato, entorno } = await enSuEntorno<ResponseBodyV2DecodedPayload>(origen, (v) => v.verifyAndDecodeNotification(signedPayload));
  const verificador = origen[entorno];
  let transaccion: TransaccionApple | null = null;
  let renovacion: JWSRenewalInfoDecodedPayload | null = null;
  try {
    if (dato.data?.signedTransactionInfo) {
      transaccion = comoTransaccion(await verificador.verifyAndDecodeTransaction(dato.data.signedTransactionInfo), entorno);
    }
    if (dato.data?.signedRenewalInfo) renovacion = await verificador.verifyAndDecodeRenewalInfo(dato.data.signedRenewalInfo);
  } catch (error) {
    if (!(error instanceof ErrorApple)) throw errorDeVerificacion(error);
    if (error.codigo !== "producto") throw error;
  }
  return {
    tipo: String(dato.notificationType ?? ""),
    subtipo: dato.subtype ? String(dato.subtype) : null,
    firmada: dato.signedDate ?? 0,
    transaccion,
    autoRenovar: renovacion?.autoRenewStatus == null ? null : Number(renovacion.autoRenewStatus) === 1,
    gracia: renovacion?.gracePeriodExpiresDate ?? null,
  };
}
