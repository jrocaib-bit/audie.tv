import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useSesion } from "../ui/useSesion";
import { PURCHASES_ENABLED } from "./config";
import { escucharCompras } from "./eventos";
import { escucharTienda, revisarCompras } from "./storekit";

/** Atiende a StoreKit desde el arranque: compras, renovaciones y transacciones que quedaron sin verificar. No pinta nada. */
export function EscuchaCompras() {
  const userId = useSesion()?.userId ?? null;
  const reintentar = useRef(false);

  useEffect(() => (PURCHASES_ENABLED ? escucharTienda() : undefined), []);

  // Sin cuenta no hay a quién activar. Al entrar se envía lo que estuviera esperando.
  useEffect(() => {
    if (PURCHASES_ENABLED && userId) void revisarCompras();
  }, [userId]);

  useEffect(() => {
    const dejar = escucharCompras((evento) => {
      if (evento.tipo === "verificada") reintentar.current = false;
      if (evento.tipo === "error" && (evento.error === "red" || evento.error === "servidor")) reintentar.current = true;
    });
    const estado = AppState.addEventListener("change", (siguiente) => {
      if (siguiente !== "active" || !reintentar.current) return;
      reintentar.current = false;
      void revisarCompras();
    });
    return () => {
      dejar();
      estado.remove();
    };
  }, []);

  return null;
}
