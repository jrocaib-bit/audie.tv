"use client";

import { indiceCapitulos } from "@audite/content/indice-capitulos";
import {
  FUENTE_TORRES_AMAT,
  capituloPedido,
  capitulosVecinos,
  destinosDeCapitulo,
  estadoDeCapitulo,
  librosDelIndice,
  nombreDeCapitulo,
  referenciaCapitulo,
  rutaCapitulo,
  textosLectura,
  textosPanel,
  type CapituloVecino,
} from "@audite/domain";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLibrary } from "@/components/library";
import { usePreferenciasTexto } from "@/lib/texto/preferencias";
import { Aviso, AvisoCuenta, ControlesTexto, EnlacesEscuchar, Versiculos, estiloLectura, useCarga, type IdiomaLectura } from "./piezas";

/** Lector de capítulos: `/leer?libro=gn&capitulo=1`. El idioma sale de `lang` o de los ajustes. */
export function LectorCapitulo() {
  const { settings } = useLibrary();
  const parametros = useSearchParams();
  const pedido = parametros.get("lang");
  const lang: IdiomaLectura = (pedido ?? settings.uiLocale) === "en" ? "en" : "es";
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
  const nombre = referenciaCapitulo({ id: libro.id, nombre: libro.titulo[lang] }, capitulo, lang);

  const ir = (libroId: string, n: number, cambios: Record<string, string> = {}) => {
    const nuevos = new URLSearchParams(parametros.toString());
    for (const [clave, valor] of Object.entries({ libro: libroId, capitulo: String(n), ...cambios })) nuevos.set(clave, valor);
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

  return (
    <main id="contenido" className="lectura min-h-dvh" data-modo={modo} style={estiloLectura(modo)}>
      <div className="mx-auto w-full max-w-3xl px-5 pt-6 pb-52 md:px-8 md:pt-10 md:pb-32">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex w-full min-w-0 gap-2 sm:w-auto">
            <label className="min-w-0 flex-1">
              <span className="sr-only">{tx.libro}</span>
              <select className="lectura-selector w-full" value={libro.id} onChange={(evento) => ir(evento.target.value, capituloPedido(indice, evento.target.value, null).capitulo)}>
                {indice.testamentos.map((testamento) => (
                  <optgroup key={testamento.id} label={testamento.titulo[lang]}>
                    {librosDelIndice({ ...indice, testamentos: [testamento] }).map((item) => <option key={item.id} value={item.id}>{item.titulo[lang]}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">{tx.capitulo}</span>
              <select className="lectura-selector tabular-nums" value={capitulo} onChange={(evento) => ir(libro.id, Number(evento.target.value))}>
                {libro.capitulos.map((item) => <option key={item.n} value={item.n}>{item.n}</option>)}
              </select>
            </label>
          </div>
          <ControlesTexto lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
        </div>

        <h1 ref={titulo} tabIndex={-1} className="font-display mt-10 text-5xl leading-[1.05] text-balance outline-none md:text-6xl">{nombre}</h1>
        {ficha?.unido ? <p className="lectura-suave mt-3 max-w-[62ch]">{ficha.unido.nota[lang]}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <EnlacesEscuchar episodios={destinos} abierto={estado?.tipo === "listo"} lang={lang} nombre={nombreDeCapitulo(libro, capitulo, lang)} />
        </div>

        <div className="mt-8 min-h-[40vh]">
          {estado === null ? <p role="status" className="lectura-suave text-lg">{tx.cargandoCapitulo}</p> : null}
          {estado?.tipo === "error" || estado?.tipo === "apagado" ? <Aviso accion={tx.reintentar} onAccion={reintentar}>{tx.errorCapitulo}</Aviso> : null}
          {estado?.tipo === "sin-sesion" || estado?.tipo === "sin-permiso" ? <AvisoCuenta motivo={estado.tipo} lang={lang} onReintentar={reintentar} /> : null}
          {estado?.tipo === "sin-texto" ? (
            <div data-estado="sin-texto">
              <p className="lectura-suave text-lg">{estado.motivo ?? tx.sinTexto}</p>
              {lang === "en" ? <button type="button" className="lectura-boton mt-4" onClick={() => ir(libro.id, capitulo, { lang: "es" })}>{tx.leerEnEspanol}</button> : null}
            </div>
          ) : null}
          {estado?.tipo === "listo" ? (
            <>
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
    </main>
  );
}
