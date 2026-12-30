import type { ErrorCompra, EventoCompra } from "./eventos";
import type { ResultadoRestaurar } from "./proceso";

type Lang = "es" | "en";

const ERRORES: Record<Lang, Record<ErrorCompra, string>> = {
  es: {
    "sin-sesion": "Entra en tu cuenta para activar la suscripción.",
    "otra-cuenta": "Esta suscripción pertenece a otra cuenta de Audite. Entra con la cuenta con la que la compraste.",
    rechazada: "No hemos podido validar la compra. Escríbenos a soporte@audite.tv.",
    red: "No hay conexión. Si ya has pagado, la suscripción se activará sola cuando vuelva.",
    servidor: "No hemos podido comprobar la compra. Si ya has pagado, volveremos a intentarlo solos.",
    tienda: "El App Store no ha podido completar la operación. Inténtalo de nuevo.",
  },
  en: {
    "sin-sesion": "Sign in to activate your subscription.",
    "otra-cuenta": "This subscription belongs to another Audite account. Sign in with the account you used to buy it.",
    rechazada: "We could not validate the purchase. Write to soporte@audite.tv.",
    red: "You are offline. If you have already paid, your subscription will activate once you are back online.",
    servidor: "We could not check the purchase. If you have already paid, we will try again automatically.",
    tienda: "The App Store could not complete the request. Please try again.",
  },
};

const FRASES = {
  es: {
    activada: "Suscripción activada.",
    inactiva: "Apple no indica ninguna suscripción activa.",
    cancelada: "Compra cancelada. No se te ha cobrado nada.",
    pendiente: "Compra pendiente de aprobación. Se activará cuando la aprueben.",
    restaurada: "Suscripción restaurada.",
    sinCompras: "No hay ninguna suscripción activa en este Apple ID.",
    restauracionCancelada: "Restauración cancelada.",
  },
  en: {
    activada: "Subscription active.",
    inactiva: "Apple does not report an active subscription.",
    cancelada: "Purchase cancelled. You have not been charged.",
    pendiente: "Purchase awaiting approval. It will activate once approved.",
    restaurada: "Subscription restored.",
    sinCompras: "There is no active subscription on this Apple ID.",
    restauracionCancelada: "Restore cancelled.",
  },
} as const;

export function textoDeEvento(evento: EventoCompra, lang: Lang): string {
  const t = FRASES[lang];
  if (evento.tipo === "error") return ERRORES[lang][evento.error];
  if (evento.tipo === "verificada") return evento.activo ? t.activada : t.inactiva;
  return t[evento.tipo];
}

export function textoDeRestauracion(resultado: ResultadoRestaurar, lang: Lang): string {
  const t = FRASES[lang];
  if (resultado.tipo === "error") return ERRORES[lang][resultado.error];
  if (resultado.tipo === "restaurada") return t.restaurada;
  return resultado.tipo === "cancelada" ? t.restauracionCancelada : t.sinCompras;
}

/** Hoja de la cuenta cuando se ha pulsado comprar o restaurar sin haber entrado. */
export function textosCuentaSuscripcion(lang: Lang): { titulo: string; sub: string } {
  return lang === "en"
    ? { titulo: "Sign in to your account", sub: "Your subscription is linked to your Audite account, so you also have it on the web." }
    : { titulo: "Entra en tu cuenta", sub: "La suscripción va unida a tu cuenta de Audite, y así la tienes también en la web." };
}

export const TEXTOS_PAYWALL = {
  es: { cargando: "Cargando los precios del App Store…", sinPrecios: "No hemos podido cargar los precios del App Store.", reintentar: "Reintentar", procesando: "Procesando…", continuar: "Continuar", suscribirme: "Suscribirme" },
  en: { cargando: "Loading App Store prices…", sinPrecios: "We could not load the App Store prices.", reintentar: "Try again", procesando: "Processing…", continuar: "Continue", suscribirme: "Subscribe" },
} as const;
