import { PRECIO } from "@audite/domain";
import { PRODUCTOS } from "./config";

export type Plan = "mensual" | "anual";

export type OfertaStore = {
  id: string;
  displayPrice: string;
  prueba: { modo: string; unidad: string; valor: number } | null;
};

export type LineaPrecio = {
  id: string;
  plan: Plan;
  precio: string;
  pruebaDias: number | null;
  origen: "tienda" | "estatico";
};

export type EntornoPrecio = "tienda" | "web" | "dev";

const DIAS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };

export function diasDePrueba(prueba: OfertaStore["prueba"]): number | null {
  if (!prueba || prueba.modo !== "free-trial") return null;
  const base = DIAS[prueba.unidad];
  if (!base || !Number.isFinite(prueba.valor) || prueba.valor <= 0) return null;
  return base * prueba.valor;
}

export function lineasDePaywall(opciones: {
  entorno: EntornoPrecio;
  tienda: readonly OfertaStore[] | null;
  ids?: { mensual: string; anual: string };
  estatico?: { mes: string; anio: string; pruebaDias: number };
}): LineaPrecio[] {
  const ids = opciones.ids ?? { mensual: PRODUCTOS.mensual.apple, anual: PRODUCTOS.anual.apple };
  const estatico = opciones.estatico ?? PRECIO;
  if (opciones.entorno !== "tienda") {
    return [
      { id: ids.mensual, plan: "mensual", precio: estatico.mes, pruebaDias: estatico.pruebaDias, origen: "estatico" },
      { id: ids.anual, plan: "anual", precio: estatico.anio, pruebaDias: estatico.pruebaDias, origen: "estatico" },
    ];
  }
  return (["mensual", "anual"] as const).map((plan) => {
    const id = ids[plan];
    const oferta = opciones.tienda?.find((item) => item.id === id);
    return {
      id,
      plan,
      precio: oferta?.displayPrice ?? "",
      pruebaDias: oferta ? diasDePrueba(oferta.prueba) : null,
      origen: "tienda" as const,
    };
  });
}

/** Con los precios de la tienda sin cargar no se vende: no se sabría qué se está aceptando. */
export function puedeComprar(linea: LineaPrecio | undefined): boolean {
  return Boolean(linea?.precio.trim());
}

/** Las dos páginas existen en /es y /en. */
export function urlCondiciones(lang: "es" | "en"): string {
  return `https://audite.tv/${lang}/condiciones`;
}

export function urlPrivacidad(lang: "es" | "en"): string {
  return `https://audite.tv/${lang}/privacidad`;
}

/** Letra que Apple pide junto al precio: prueba, precio, periodo, renovación y dónde se cancela. Vacía sin precio. */
export function textoRenovacion(lang: "es" | "en", linea: Pick<LineaPrecio, "plan" | "precio" | "pruebaDias">): string {
  const precio = linea.precio.trim();
  if (!precio) return "";
  const dias = linea.pruebaDias;
  if (lang === "en") {
    const importe = `${precio} per ${linea.plan === "anual" ? "year" : "month"}`;
    return `${dias ? `${dias} days free, then ${importe}` : importe}. Charged to your Apple ID. Renews automatically unless you cancel at least 24 hours before the period ends. Manage or cancel in Settings.`;
  }
  const importe = `${precio} al ${linea.plan === "anual" ? "año" : "mes"}`;
  return `${dias ? `${dias} días gratis y después ${importe}` : importe}. Se cobra en tu Apple ID. Se renueva automáticamente salvo que canceles al menos 24 h antes de que acabe el periodo. Se gestiona y se cancela en Ajustes.`;
}

export const TIENDA_DEMO: OfertaStore[] = [
  { id: PRODUCTOS.mensual.apple, displayPrice: "1,99 €", prueba: { modo: "free-trial", unidad: "week", valor: 1 } },
  { id: PRODUCTOS.anual.apple, displayPrice: "8,00 €", prueba: { modo: "free-trial", unidad: "week", valor: 1 } },
];

export async function pedirCompra(
  activo: boolean,
  id: string,
  tienda: { requestPurchase: (id: string) => Promise<void> },
): Promise<"omitida" | "pedida"> {
  if (!activo) return "omitida";
  await tienda.requestPurchase(id);
  return "pedida";
}

function numeroDePrecio(precio: string): number | null {
  const m = precio.replace(/\s/g, "").match(/\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Porcentaje que se ahorra con el anual frente a doce meses sueltos (null si no se puede calcular). */
export function ahorroAnual(mes: string, anio: string): number | null {
  const m = numeroDePrecio(mes);
  const a = numeroDePrecio(anio);
  if (m === null || a === null) return null;
  const ahorro = Math.round((1 - a / (m * 12)) * 100);
  return ahorro > 0 ? ahorro : null;
}
