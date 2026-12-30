/**
 * De una transacción de StoreKit a un acceso activo: verificar en el servidor y, solo si confirma, darla por terminada.
 * Una transacción sin terminar vuelve a llegar en el siguiente arranque, así que un fallo nunca pierde una compra.
 */
import { IDS_APPLE } from "./config";
import { eventoDeErrorTienda, type ErrorCompra, type EventoCompra } from "./eventos";
import type { PeticionCompra, Verificacion } from "./servidor";

export type Transaccion = PeticionCompra & {
  productId: string;
  pendiente: boolean;
  /** `finishTransaction` de StoreKit. */
  finalizar: () => Promise<void>;
};

export type ResultadoRestaurar = { tipo: "restaurada" } | { tipo: "sin-compras" } | { tipo: "cancelada" } | { tipo: "error"; error: ErrorCompra };

type Dependencias = {
  verificar: (compra: PeticionCompra) => Promise<Verificacion>;
  emitir: (evento: EventoCompra) => void;
};

export function crearProcesador({ verificar, emitir }: Dependencias) {
  /** La misma compra llega a la vez por el listener y por la respuesta de la compra: se envía una sola vez. */
  const enCurso = new Map<string, Promise<Verificacion>>();

  async function comprobar(compra: Transaccion): Promise<Verificacion> {
    const { jws, transactionId, entorno } = compra;
    const resultado = await verificar({ jws, transactionId, entorno });
    // Si falla el cierre, el acceso ya está activo: StoreKit la volverá a entregar.
    if (resultado.ok) await compra.finalizar().catch(() => undefined);
    emitir(resultado.ok ? { tipo: "verificada", activo: resultado.activo, producto: resultado.producto } : { tipo: "error", error: resultado.error });
    return resultado;
  }

  /** Null si no hay nada que verificar: es de otro producto o está pendiente de aprobación. */
  async function procesar(compra: Transaccion): Promise<Verificacion | null> {
    if (!(IDS_APPLE as readonly string[]).includes(compra.productId)) return null;
    if (compra.pendiente) {
      emitir({ tipo: "pendiente" });
      return null;
    }
    const previa = enCurso.get(compra.transactionId);
    if (previa) return previa;
    const promesa = comprobar(compra).finally(() => enCurso.delete(compra.transactionId));
    enCurso.set(compra.transactionId, promesa);
    return promesa;
  }

  async function restaurar(haySesion: boolean, leer: () => Promise<Transaccion[]>): Promise<ResultadoRestaurar> {
    if (!haySesion) return { tipo: "error", error: "sin-sesion" };
    let compras: Transaccion[];
    try {
      compras = await leer();
    } catch (error) {
      const evento = eventoDeErrorTienda(error);
      if (evento.tipo === "cancelada") return { tipo: "cancelada" };
      return { tipo: "error", error: evento.tipo === "error" ? evento.error : "tienda" };
    }
    const resultados = (await Promise.all(compras.map(procesar))).filter((r) => r !== null);
    if (resultados.some((r) => r.ok && r.activo)) return { tipo: "restaurada" };
    const fallo = resultados.find((r) => !r.ok);
    return fallo && !fallo.ok ? { tipo: "error", error: fallo.error } : { tipo: "sin-compras" };
  }

  return { procesar, restaurar };
}
