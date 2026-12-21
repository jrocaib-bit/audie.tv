export const URL_APP_STORE = "https://apps.apple.com/app/id6833136641";
export const URL_PLAY_STORE = "https://play.google.com/store/apps/details?id=tv.audite.app";

export type TiendasApp = { apple: string; google: string };

/** Pura: decide con la marca que se le pasa. No lee el entorno, así que es segura en cliente. */
export function tiendasVisibles(marca: string | undefined): TiendasApp | null {
  if (marca !== "true") return null;
  return { apple: URL_APP_STORE, google: URL_PLAY_STORE };
}

/**
 * Solo en Server Components: `STORES_LIVE` no lleva prefijo `NEXT_PUBLIC_`, así que en el navegador vale
 * `undefined`. El resultado se pasa como prop `tiendas` a los Client Components.
 */
export function tiendasDelServidor(): TiendasApp | null {
  return tiendasVisibles(process.env.STORES_LIVE);
}
