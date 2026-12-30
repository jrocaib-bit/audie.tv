"use client";

import {
  COLOR_HEX,
  PALETA_TEXTO,
  TAMANOS_TEXTO,
  corteAntes,
  nombreCorto,
  textosLectura,
  textosPanel,
  versiculoQueSuena,
  type AudioLectura,
  type ColorLiturgico,
  type ModoTexto,
  type VersiculoLectura,
} from "@audite/domain";
import { Headphones, Moon, Pause, Play, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useLibrary } from "@/components/library";
import { destinoSiFalla } from "@/lib/audio-acceso";
import { pedirTexto } from "@/lib/texto/pedir";
import "./lectura.css";

export type IdiomaLectura = "es" | "en";

export function estiloLectura(modo: ModoTexto): CSSProperties {
  const p = PALETA_TEXTO[modo];
  return { "--l-fondo": p.fondo, "--l-tinta": p.tinta, "--l-suave": p.suave, "--l-numero": p.numero, "--l-actual": p.actual, "--l-borde": p.borde, colorScheme: modo === "dia" ? "light" : "dark" } as CSSProperties;
}

/** Pide una ruta y la traduce a un estado. `null` mientras carga. `leer` tiene que ser una función estable. */
export function useCarga<T>(ruta: string, leer: (estado: number, cuerpo: unknown) => T): { valor: T | null; reintentar: () => void } {
  const [intento, setIntento] = useState(0);
  const [hecho, setHecho] = useState<{ clave: string; valor: T } | null>(null);
  const clave = `${ruta}#${intento}`;
  useEffect(() => {
    let vivo = true;
    pedirTexto(ruta)
      .catch(() => ({ estado: 0, cuerpo: null }))
      .then(({ estado, cuerpo }) => {
        if (vivo) setHecho({ clave, valor: leer(estado, cuerpo) });
      });
    return () => {
      vivo = false;
    };
  }, [ruta, clave, leer]);
  return { valor: hecho?.clave === clave ? hecho.valor : null, reintentar: () => setIntento((n) => n + 1) };
}

export function PuntoColor({ color }: { color: ColorLiturgico }) {
  return <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full border border-current" style={{ background: COLOR_HEX[color] }} />;
}

export function ControlesTexto({ lang, tamano, modo, onTamano, onModo }: { lang: IdiomaLectura; tamano: number; modo: ModoTexto; onTamano: (delta: -1 | 1) => void; onModo: () => void }) {
  const tx = textosPanel(lang);
  return (
    <div role="group" aria-label={textosLectura(lang).ajustes} className="flex shrink-0 items-center">
      <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.menos} disabled={tamano === 0} onClick={() => onTamano(-1)}>
        <span className="text-sm">A</span>
      </button>
      <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.mas} disabled={tamano === TAMANOS_TEXTO.length - 1} onClick={() => onTamano(1)}>
        <span className="text-xl">A</span>
      </button>
      <button type="button" className="lectura-boton lectura-redondo" aria-label={modo === "noche" ? tx.modoDia : tx.modoNoche} onClick={onModo}>
        {modo === "noche" ? <Sun aria-hidden="true" className="size-5" strokeWidth={1.5} /> : <Moon aria-hidden="true" className="size-5" strokeWidth={1.5} />}
      </button>
    </div>
  );
}

/** Versículos en columna. Resalta el que suena solo si hay tiempos de ese episodio. */
export function Versiculos({ versiculos, audio, lang, tamano }: { versiculos: readonly VersiculoLectura[]; audio: AudioLectura | null; lang: IdiomaLectura; tamano: number }) {
  const { player } = useLibrary();
  const tx = textosLectura(lang);
  const suena = player.episodeId && player.status !== "idle" ? { id: player.episodeId, segundo: player.globalTime } : null;
  const actual = versiculoQueSuena({ versiculos: versiculos as VersiculoLectura[], audio }, suena);
  return (
    <div lang="es" className="lectura-cuerpo" data-testid="versiculos" style={{ fontSize: `${TAMANOS_TEXTO[tamano]}px` }}>
      {versiculos.map((versiculo, i) => {
        const corte = corteAntes(versiculos, i);
        return (
          <div key={`${versiculo.ref}-${i}`}>
            {corte === "capitulo" ? <p lang={lang} className="lectura-capitulo">{versiculo.episodio.startsWith("sal-") ? tx.salmo : tx.capitulo} {versiculo.cap}</p> : null}
            <p className="lectura-versiculo" data-corte={corte ?? undefined} aria-current={i === actual ? "true" : undefined}>
              <span lang={lang} className="sr-only">{tx.versiculo} {versiculo.v}. </span>
              <span aria-hidden="true" className="lectura-numero">{versiculo.v}</span>
              {versiculo.texto}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Pausa y reanuda el episodio cargado en el reproductor sin salir de la lectura. Sin nada cargado no ocupa sitio.
 * Es la última pieza de la página: se queda pegada al borde de abajo en su propia franja y, al final, va detrás del texto.
 */
export function ControlAudio({ lang }: { lang: IdiomaLectura }) {
  const { catalog, player, toggle, playEpisode } = useLibrary();
  const tx = textosLectura(lang);
  const episodio = player.status === "idle" ? undefined : catalog.episodes.find((item) => item.id === player.episodeId);
  if (!episodio) return null;
  const suena = player.status === "playing";
  const nombre = nombreCorto(episodio, lang);
  const Dibujo = suena ? Pause : Play;
  return (
    <div role="group" aria-label={tx.audio} data-control-audio={player.status} className="lectura-audio">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-1 px-2 md:px-6">
        {/* Tras un fallo, reanudar no basta: hay que volver a cargar el episodio. */}
        <button type="button" className="lectura-boton lectura-redondo" aria-label={`${suena ? tx.pausar : tx.reanudar}: ${nombre}`} onClick={() => (player.status === "error" ? playEpisode(episodio.id) : toggle())}>
          <Dibujo aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </button>
        <p className="min-w-0 truncate text-[0.9375rem]">{nombre}</p>
      </div>
    </div>
  );
}

/**
 * Aviso con la salida que toca: entrar, membresía o volver a intentarlo. `registro` es la dirección de acceso de las
 * lecturas del día, que son gratis con cuenta: con ella el aviso lo explica y lleva allí.
 */
export function AvisoCuenta({ motivo, lang, onReintentar, registro }: { motivo: "sin-sesion" | "sin-permiso" | "temporal"; lang: IdiomaLectura; onReintentar: () => void; registro?: string }) {
  const tx = textosLectura(lang);
  const oro = "sala-boton inline-flex min-h-12 items-center justify-center rounded-full bg-[#E0C48A] px-6 font-semibold text-[#100E0C] hover:bg-[#C9A96E]";
  const texto = motivo === "sin-sesion" ? (registro ? tx.registro : tx.sinSesion) : motivo === "sin-permiso" ? tx.sinPermiso : tx.temporal;
  return (
    <div role="note" data-bloqueo={motivo} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5" style={{ borderColor: "var(--l-borde)", background: "var(--l-actual)" }}>
      <p className="text-lg">{texto}</p>
      {motivo === "temporal" ? (
        <button type="button" className="lectura-boton" onClick={onReintentar}>{tx.reintentar}</button>
      ) : (
        <Link href={registro ?? destinoSiFalla(motivo === "sin-sesion" ? 401 : 403, lang) ?? `/${lang}/entrar`} className={oro}>{motivo === "sin-sesion" ? (registro ? tx.registroAccion : tx.entrar) : tx.prueba}</Link>
      )}
    </div>
  );
}

export function Aviso({ children, accion, onAccion }: { children: ReactNode; accion?: string; onAccion?: () => void }) {
  return (
    <div role="alert" className="py-10">
      <p className="text-lg">{children}</p>
      {accion ? <button type="button" className="lectura-boton mt-4" onClick={onAccion}>{accion}</button> : null}
    </div>
  );
}

/**
 * Enlaces a los episodios. Con el texto abierto van al reproductor y, si no, a la ficha pública del episodio. Los de
 * `cerrados` tienen el texto abierto pero no el audio: lo dicen y van también a la ficha.
 */
export function EnlacesEscuchar({ episodios, abierto, cerrados = [], lang, nombre }: { episodios: readonly { id: string; segundo?: number }[]; abierto: boolean; cerrados?: readonly string[]; lang: IdiomaLectura; nombre: string }) {
  const { catalog } = useLibrary();
  const tx = textosLectura(lang);
  return (
    <>
      {episodios.map((episodio, i) => {
        const grabado = catalog.episodes.some((item) => item.id === episodio.id);
        const cerrado = cerrados.includes(episodio.id);
        const enReproductor = abierto && grabado && !cerrado;
        const segundo = episodio.segundo != null ? Math.floor(episodio.segundo) : null;
        const id = encodeURIComponent(episodio.id);
        const href = enReproductor ? `/ahora?e=${id}${segundo != null ? `&t=${segundo}` : ""}` : `/${lang}/oir/${id}${segundo != null ? `?t=${segundo}` : ""}`;
        const accion = episodios.length > 1 ? tx.escucharParte(i + 1, episodios.length) : tx.escucharEpisodio;
        const texto = grabado && cerrado ? tx.soloPremium(accion) : accion;
        return (
          <Link key={episodio.id} href={href} prefetch={false} className="lectura-boton" aria-label={`${texto}. ${nombre}`}>
            <Headphones aria-hidden="true" className="size-4" strokeWidth={1.5} />
            {texto}
          </Link>
        );
      })}
    </>
  );
}
