"use client";

import { indiceCapitulos } from "@audite/content/indice-capitulos";
import {
  FUENTE_TORRES_AMAT,
  capituloPedido,
  capitulosVecinos,
  destinosDeCapitulo,
  entradasDeAudio,
  estadoDeCapitulo,
  librosDelIndice,
  nombreDeCapitulo,
  referenciaCapitulo,
  rutaCapitulo,
  rutaLeerCapitulo,
  textosLectura,
  textosPanel,
  type CapituloVecino,
} from "@audite/domain";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { usePreferenciasTexto } from "@/lib/texto/preferencias";
import { Aviso, AvisoCuenta, ControlAudio, ControlesTexto, EnlacesEscuchar, Versiculos, estiloLectura, useCarga, type IdiomaLectura } from "./piezas";

/** Lector de capítulos: `/es/biblia/leer?libro=gn&capitulo=1`. */
export function LectorCapitulo({ lang }: { lang: IdiomaLectura }) {
  const parametros = useSearchParams();
  const tx = textosLectura(lang);
  const indice = indiceCapitulos();
  const { libro, capitulo } = capituloPedido(indice, parametros.get("libro"), parametros.get("capitulo"));
  const { anterior, siguiente } = capitulosVecinos(indice, libro.id, capitulo, lang);
  const { tamano, modo, cambiarTamano, alternarModo } = usePreferenciasTexto();
  const { valor: estado, reintentar } = useCarga(rutaCapitulo(libro.id, capitulo, lang), estadoDeCapitulo);
  const titulo = useRef<HTMLHeadingElement>(null);
  const navegado = useRef(false);
  const ficha = libro.capitulos.find((item) => item.n === capitulo);
  const destinos = ficha ? destinosDeCapitulo(ficha) : [];
  const entradas = estado?.tipo === "listo" ? entradasDeAudio(destinos.map((destino) => destino.id), estado.capitulo.versiculos) : destinos;
  const nombre = referenciaCapitulo({ id: libro.id, nombre: libro.titulo[lang] }, capitulo, lang);

  const ir = (libroId: string, n: number) => {
    const nuevos = new URLSearchParams(parametros.toString());
    nuevos.set("libro", libroId);
    nuevos.set("capitulo", String(n));
    navegado.current = true;
    window.history.pushState(null, "", `?${nuevos.toString()}`);
  };

  // Al pasar de capítulo se empieza por arriba, con el foco en el título.
  useEffect(() => {
    if (!navegado.current) return;
    navegado.current = false;
    window.scrollTo(0, 0);
    titulo.current?.focus({ preventScroll: true });
  }, [libro.id, capitulo]);

  const paso = (vecino: CapituloVecino | null, etiqueta: string, sentido: "anterior" | "siguiente") =>
    vecino ? (
      <button type="button" className="lectura-boton min-w-0 px-5 py-3 whitespace-normal" aria-label={`${etiqueta}: ${vecino.nombre}`} data-paso={sentido} onClick={() => ir(vecino.libro, vecino.capitulo)}>
        {sentido === "anterior" ? `← ${vecino.nombre}` : `${vecino.nombre} →`}
      </button>
    ) : (
      <span />
    );

  /** El mismo paso, junto al título. Sin vecino queda el hueco, para que la otra flecha no se mueva. */
  const pasoCorto = (vecino: CapituloVecino | null, etiqueta: string, Flecha: typeof ChevronLeft) =>
    vecino ? (
      <button type="button" className="lectura-boton lectura-redondo" aria-label={`${etiqueta}: ${vecino.nombre}`} onClick={() => ir(vecino.libro, vecino.capitulo)}>
        <Flecha aria-hidden="true" className="size-5" strokeWidth={1.5} />
      </button>
    ) : (
      <span className="size-11" />
    );

  return (
    <main id="contenido" className="lectura min-h-dvh" data-modo={modo} style={estiloLectura(modo)}>
      <div className="mx-auto w-full max-w-3xl px-4 pt-3 pb-28 md:px-8 md:pt-6">
        <div className="lectura-barra flex-nowrap gap-1">
          <div className="flex min-w-0 flex-1 gap-1 sm:max-w-sm sm:gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{tx.libro}</span>
              <select className="lectura-selector" value={libro.id} onChange={(evento) => ir(evento.target.value, capituloPedido(indice, evento.target.value, null).capitulo)}>
                {indice.testamentos.map((testamento) => (
                  <optgroup key={testamento.id} label={testamento.titulo[lang]}>
                    {librosDelIndice({ ...indice, testamentos: [testamento] }).map((item) => <option key={item.id} value={item.id}>{item.titulo[lang]}</option>)}
                  </optgroup>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="lectura-suave pointer-events-none absolute top-3.5 right-1.5 size-4" strokeWidth={1.5} />
            </label>
            <label className="relative shrink-0">
              <span className="sr-only">{tx.capitulo}</span>
              <select className="lectura-selector tabular-nums" value={capitulo} onChange={(evento) => ir(libro.id, Number(evento.target.value))}>
                {libro.capitulos.map((item) => <option key={item.n} value={item.n}>{item.n}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="lectura-suave pointer-events-none absolute top-3.5 right-1.5 size-4" strokeWidth={1.5} />
            </label>
          </div>
          <ControlesTexto lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
        </div>

        <div className="mt-6 flex items-start justify-between gap-2 md:mt-10">
          <h1 ref={titulo} tabIndex={-1} className="font-display min-w-0 pt-1.5 text-2xl leading-[1.15] break-words outline-none md:pt-0 md:text-5xl">{nombre}</h1>
          <div role="group" aria-label={tx.capitulos} className="flex shrink-0 gap-1">
            {pasoCorto(anterior, tx.capituloAnterior, ChevronLeft)}
            {pasoCorto(siguiente, tx.capituloSiguiente, ChevronRight)}
          </div>
        </div>
        {ficha?.unido ? <p className="lectura-suave mt-3 max-w-[62ch]">{ficha.unido.nota[lang]}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <EnlacesEscuchar episodios={entradas} abierto={estado?.tipo === "listo"} lang={lang} nombre={nombreDeCapitulo(libro, capitulo, lang)} />
        </div>

        <div className="mt-6 min-h-[40vh]">
          {estado === null ? <p role="status" className="lectura-suave text-lg">{tx.cargandoCapitulo}</p> : null}
          {estado?.tipo === "error" || estado?.tipo === "apagado" ? <Aviso accion={tx.reintentar} onAccion={reintentar}>{tx.errorCapitulo}</Aviso> : null}
          {estado?.tipo === "sin-sesion" || estado?.tipo === "sin-permiso" ? <AvisoCuenta motivo={estado.tipo} lang={lang} onReintentar={reintentar} /> : null}
          {estado?.tipo === "sin-texto" ? (
            <div data-estado="sin-texto">
              <p className="lectura-suave text-lg">{estado.motivo ?? tx.sinTexto}</p>
              {lang === "en" ? <Link className="lectura-boton mt-4" href={rutaLeerCapitulo("es", libro.id, capitulo)}>{tx.leerEnEspanol}</Link> : null}
            </div>
          ) : null}
          {estado?.tipo === "listo" ? (
            <>
              {estado.capitulo.nota ? <p data-testid="nota-capitulo" className="lectura-suave mb-6 max-w-[62ch]">{estado.capitulo.nota}</p> : null}
              <Versiculos versiculos={estado.capitulo.versiculos} audio={estado.capitulo.audio} lang={lang} tamano={tamano} />
              <p data-testid="aviso-fuente" className="lectura-suave mt-10 max-w-[62ch] text-sm">
                {estado.capitulo.muestra ? textosPanel(lang).muestra : estado.capitulo.fuente === FUENTE_TORRES_AMAT ? textosPanel(lang).avisoTorresAmat : estado.capitulo.credito}
              </p>
            </>
          ) : null}
        </div>

        <nav aria-label={tx.capitulos} className="mt-10 flex items-stretch justify-between gap-3 border-t pt-6" style={{ borderColor: "var(--l-borde)" }}>
          {paso(anterior, tx.capituloAnterior, "anterior")}
          {paso(siguiente, tx.capituloSiguiente, "siguiente")}
        </nav>
      </div>
      <ControlAudio lang={lang} />
    </main>
  );
}
