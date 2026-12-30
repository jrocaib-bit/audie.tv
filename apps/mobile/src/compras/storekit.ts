import { Platform } from "react-native";
import { tokenAcceso } from "../auth";
import { baseDeContenido } from "../entorno";
import { emitirCompra, eventoDeErrorTienda } from "./eventos";
import { crearProcesador, type ResultadoRestaurar } from "./proceso";
import { verificarEnServidor } from "./servidor";
import type { OfertaStore } from "./tienda";

/** StoreKit solo existe en la app compilada. */
const sinTienda = () => Platform.OS === "web" || __DEV__;

const procesador = crearProcesador({
  verificar: async (compra) => verificarEnServidor(compra, { base: baseDeContenido(), token: await tokenAcceso(), fetch: (url, init) => fetch(url, init) }),
  emitir: emitirCompra,
});

export async function leerTienda(skus: readonly string[]): Promise<OfertaStore[] | null> {
  if (sinTienda()) return null;
  const nativo = await import("./storekit-nativo");
  return nativo.leerTienda(skus);
}

/** Compra y verifica. El resultado se conoce por `escucharCompras`; la promesa solo dice que ha terminado. */
export async function comprarNativo(id: string, userId: string): Promise<void> {
  if (sinTienda()) return;
  const nativo = await import("./storekit-nativo");
  try {
    await Promise.all((await nativo.comprar(id, userId)).map(procesador.procesar));
  } catch (error) {
    emitirCompra(eventoDeErrorTienda(error));
  }
}

export async function restaurarCompras(): Promise<ResultadoRestaurar> {
  const haySesion = Boolean(await tokenAcceso());
  return procesador.restaurar(haySesion, async () => {
    if (sinTienda()) return [];
    const nativo = await import("./storekit-nativo");
    return nativo.restaurar();
  });
}

/** Vuelve a enviar las suscripciones activas del dispositivo: al arrancar, al entrar en la cuenta y tras un fallo de red. */
export async function revisarCompras(): Promise<void> {
  if (sinTienda()) return;
  const nativo = await import("./storekit-nativo");
  await nativo
    .comprasActivas()
    .then((compras) => Promise.all(compras.map(procesador.procesar)))
    .catch(() => undefined);
}

export function escucharTienda(): () => void {
  if (sinTienda()) return () => undefined;
  let vivo = true;
  let dejar = () => {};
  void import("./storekit-nativo").then((nativo) => {
    if (vivo) dejar = nativo.escuchar((compra) => void procesador.procesar(compra), (error) => emitirCompra(eventoDeErrorTienda(error)));
  });
  return () => {
    vivo = false;
    dejar();
  };
}
