import {
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  isEligibleForIntroOfferIOS,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type ProductSubscriptionIOS,
  type Purchase,
} from "expo-iap";
import { PURCHASES_ENABLED } from "./config";
import type { Transaccion } from "./proceso";
import type { OfertaStore } from "./tienda";

function pruebaDe(producto: ProductSubscriptionIOS): OfertaStore["prueba"] {
  const oferta = producto.subscriptionOffers?.find((item) => item.type === "introductory" && item.paymentMode === "free-trial");
  const periodo = oferta?.period;
  if (oferta && periodo && periodo.unit !== "unknown") {
    return { modo: "free-trial", unidad: periodo.unit, valor: (oferta.periodCount ?? 1) * periodo.value };
  }
  const unidad = producto.introductoryPriceSubscriptionPeriodIOS;
  if (producto.introductoryPricePaymentModeIOS === "free-trial" && unidad && unidad !== "empty") {
    const periodos = Number(producto.introductoryPriceNumberOfPeriodsIOS ?? "1");
    return { modo: "free-trial", unidad, valor: Number.isFinite(periodos) && periodos > 0 ? periodos : 1 };
  }
  return null;
}

function transaccionDe(compra: Purchase): Transaccion {
  const entorno = "environmentIOS" in compra ? compra.environmentIOS : null;
  return {
    productId: compra.productId,
    transactionId: ("transactionId" in compra ? compra.transactionId : null) ?? compra.id,
    // En iOS, `purchaseToken` es el JWS de StoreKit 2.
    jws: compra.purchaseToken ?? null,
    entorno: entorno === "Production" || entorno === "Sandbox" ? entorno : null,
    pendiente: compra.purchaseState === "pending",
    finalizar: () => finishTransaction({ purchase: compra, isConsumable: false }),
  };
}

/** Apple da una sola prueba por grupo. A quien ya la gastó no se le promete otra. Si no se sabe, decide la hoja de Apple. */
async function pruebaDisponible(producto: ProductSubscriptionIOS): Promise<boolean> {
  if (!producto.subscriptionGroupIdIOS) return true;
  return isEligibleForIntroOfferIOS(producto.subscriptionGroupIdIOS).catch(() => true);
}

export async function leerTienda(skus: readonly string[]): Promise<OfertaStore[] | null> {
  await initConnection();
  const productos = await fetchProducts({ skus: [...skus], type: "subs" });
  if (!productos) return null;
  const ofertas: OfertaStore[] = [];
  for (const producto of productos) {
    if (producto.platform !== "ios" || producto.type !== "subs") continue;
    const prueba = pruebaDe(producto);
    ofertas.push({ id: producto.id, displayPrice: producto.displayPrice, prueba: prueba && (await pruebaDisponible(producto)) ? prueba : null });
  }
  return ofertas;
}

/**
 * Abre la hoja de compra. Devuelve lo comprado sin darlo por terminado: eso va después de verificarlo en el servidor.
 * El listener entrega la misma transacción.
 */
export async function comprar(id: string, userId: string): Promise<Transaccion[]> {
  if (!PURCHASES_ENABLED || !userId) return [];
  await initConnection();
  const compra = await requestPurchase({
    request: {
      apple: { sku: id, appAccountToken: userId },
      google: { skus: [id], obfuscatedAccountId: userId },
    },
    type: "subs",
  });
  if (!compra) return [];
  return (Array.isArray(compra) ? compra : [compra]).map(transaccionDe);
}

export async function comprasActivas(): Promise<Transaccion[]> {
  await initConnection();
  return (await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true })).map(transaccionDe);
}

/** Sincroniza con el App Store, que puede pedir la contraseña, y lee las suscripciones activas. */
export async function restaurar(): Promise<Transaccion[]> {
  await initConnection();
  await restorePurchases();
  return comprasActivas();
}

/** Compras, renovaciones y transacciones sin terminar. Hay que suscribirse antes de conectar para no perder las del arranque. */
export function escuchar(alComprar: (compra: Transaccion) => void, alFallar: (error: unknown) => void): () => void {
  const compras = purchaseUpdatedListener((compra) => alComprar(transaccionDe(compra)));
  const errores = purchaseErrorListener(alFallar);
  void initConnection().catch(() => undefined);
  return () => {
    compras.remove();
    errores.remove();
  };
}
