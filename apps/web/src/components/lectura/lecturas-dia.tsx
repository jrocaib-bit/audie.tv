"use client";

import {
  acotarFecha,
  bloqueoDeMisa,
  dentroDeRango,
  diaCorto,
  elegirOpcion,
  entradasDeAudio,
  estadoDeDia,
  fechaLarga,
  fechaPedida,
  fechaSinDia,
  hrefEntrarConNext,
  lugarInicial,
  motivoDeMisaVacia,
  nombreDeColor,
  nombreDeLectura,
  nombreDeOpcion,
  nombreDeRango,
  rotulosDelIndice,
  rutaLecturas,
  rutaLugarLectura,
  sumarDias,
  textosLectura,
  textosPanel,
  tiraDeDias,
  type Eleccion,
  type LecturaServida,
  type LecturasDelDia,
  type RangoFechas,
} from "@audite/domain";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePreferenciasTexto } from "@/lib/texto/preferencias";
import { Calendario } from "./calendario";
import { Aviso, AvisoCuenta, ControlAudio, ControlesTexto, EnlacesEscuchar, PuntoColor, Versiculos, estiloLectura, useCarga, type IdiomaLectura } from "./piezas";

const idSeccion = (i: number) => `lectura-${i + 1}`;

function sinMovimiento(): boolean {
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Lleva a una lectura y pone ahí el foco, para seguir con el teclado o el lector de pantalla. */
function irALectura(i: number) {
  const seccion = document.getElementById(idSeccion(i));
  seccion?.scrollIntoView?.({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" });
  seccion?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
}

export function LecturasDia({ lang, hoy, rango }: { lang: IdiomaLectura; hoy: string; rango: RangoFechas }) {
  const tx = textosLectura(lang);
  const parametros = useSearchParams();
  const fecha = fechaPedida(parametros.get("fecha"), hoy);
  const { tamano, modo, cambiarTamano, alternarModo } = usePreferenciasTexto();
  const { valor: estado, reintentar } = useCarga(rutaLecturas(fecha, lang), estadoDeDia);
  const [calendario, setCalendario] = useState(false);
  const tira = tiraDeDias(fecha, rango);

  /** La fecha vive en la dirección: se puede recargar, compartir y volver atrás. */
  const irADia = (dia: string) => {
    setCalendario(false);
    const nuevos = new URLSearchParams(parametros.toString());
    // La misa y la lectura eran del día anterior.
    for (const clave of ["misa", "lectura", "opcion"]) nuevos.delete(clave);
    nuevos.set("fecha", dia);
    window.history.pushState(null, "", `?${nuevos.toString()}`);
  };
  const irASemana = (delta: number) => irADia(acotarFecha(sumarDias(fecha, delta), rango));

  return (
    <main id="contenido" className="lectura" data-modo={modo} style={estiloLectura(modo)}>
      <div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-28 md:px-8 md:pt-5">
        <div className="lectura-barra">
          <div className="flex items-center">
            <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.semanaAnterior} disabled={!dentroDeRango(sumarDias(tira[0]!, -1), rango)} onClick={() => irASemana(-7)}>
              <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.5} />
            </button>
            <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.semanaSiguiente} disabled={!dentroDeRango(sumarDias(tira[6]!, 1), rango)} onClick={() => irASemana(7)}>
              <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.5} />
            </button>
            <button type="button" className="lectura-boton px-0 sm:px-3" aria-label={calendario ? tx.cerrarCalendario : tx.calendario} aria-expanded={calendario} onClick={() => setCalendario((abierto) => !abierto)}>
              <CalendarDays aria-hidden="true" className="size-5" strokeWidth={1.5} />
              <span className="hidden sm:inline">{calendario ? tx.cerrarCalendario : tx.calendario}</span>
            </button>
            {fecha !== hoy && dentroDeRango(hoy, rango) ? <button type="button" className="lectura-boton px-1 sm:px-3" aria-label={tx.volverHoy} onClick={() => irADia(hoy)}>{tx.hoy}</button> : null}
          </div>
          <ControlesTexto lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
        </div>

        <nav aria-label={tx.dias} className="mt-1">
          <ol className="grid grid-cols-7 gap-1">
            {tira.map((dia) => (
              <li key={dia}>
                <button
                  type="button"
                  className="lectura-boton h-13 w-full min-w-0 flex-col gap-0.5 border-transparent px-0"
                  disabled={!dentroDeRango(dia, rango)}
                  aria-label={dia === hoy ? `${fechaLarga(dia, lang)}. ${tx.hoy}` : fechaLarga(dia, lang)}
                  aria-current={dia === fecha ? "true" : undefined}
                  onClick={() => irADia(dia)}
                  style={{ borderRadius: "1rem", ...(dia === hoy && dia !== fecha ? { borderColor: "var(--l-numero)" } : {}) }}
                >
                  <span className="text-xs">{diaCorto(dia, lang)}</span>
                  <span className="text-lg leading-tight tabular-nums">{Number(dia.slice(8))}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        {calendario ? <Calendario key={`mes-${fecha}`} fecha={fecha} hoy={hoy} rango={rango} lang={lang} onElegir={irADia} /> : null}

        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 md:mt-4">
          <p className="lectura-rotulo sr-only sm:not-sr-only">{tx.lecturasDelDia}</p>
          <p className="lectura-fecha lectura-suave text-[0.9375rem]" data-fecha={fecha}>{fechaLarga(fecha, lang)}</p>
        </div>
        {estado === null ? <p role="status" className="lectura-suave min-h-[60vh] pt-6 text-lg">{tx.cargando}</p> : null}
        {estado?.tipo === "error" || estado?.tipo === "apagado" ? <Aviso accion={tx.reintentar} onAccion={reintentar}>{tx.error}</Aviso> : null}
        {estado?.tipo === "fuera-de-rango" ? (
          <Aviso accion={tx.irA(fechaSinDia(acotarFecha(fecha, estado.rango), lang))} onAccion={() => irADia(acotarFecha(fecha, estado.rango))}>
            {tx.fueraDeRango(fechaSinDia(estado.rango.desde, lang), fechaSinDia(estado.rango.hasta, lang))}
          </Aviso>
        ) : null}
        {estado?.tipo === "listo" ? <Dia key={`dia-${estado.dia.fecha}`} dia={estado.dia} lang={lang} tamano={tamano} onReintentar={reintentar} /> : null}
      </div>
      <ControlAudio lang={lang} />
    </main>
  );
}

function Dia({ dia, lang, tamano, onReintentar }: { dia: LecturasDelDia; lang: IdiomaLectura; tamano: number; onReintentar: () => void }) {
  const tx = textosLectura(lang);
  const parametros = useSearchParams();
  // Al volver de entrar en la cuenta, la dirección trae la misa y la lectura en las que se estaba.
  const [inicio] = useState(() => lugarInicial(dia.misas, { misa: parametros.get("misa"), lectura: parametros.get("lectura"), opcion: parametros.get("opcion") }));
  const [misaId, setMisaId] = useState(inicio.misaId);
  const [eleccion, setEleccion] = useState<Eleccion>(inicio.eleccion);
  useEffect(() => {
    if (inicio.lectura !== null) irALectura(inicio.lectura);
  }, [inicio]);
  const misa = dia.misas.find((item) => item.id === misaId) ?? dia.misas[0];
  const rango = nombreDeRango(dia.celebracion.rango, lang);
  const color = misa?.color ?? dia.color;
  const vacia = misa ? motivoDeMisaVacia(misa) : null;
  const lecturas = vacia ? [] : (misa?.lecturas ?? []);
  const rotulos = rotulosDelIndice(lecturas, lang);
  const visible = useLecturaVisible(`${dia.fecha}.${misaId}`, lecturas.length);
  const { fila, lados, medir, mover } = useFila(rotulos.join("|"));
  const bloqueo = misa ? bloqueoDeMisa(misa) : null;
  const hayTexto = lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.versiculos));
  /** Acceso que devuelve a esta misa y, si se dice cuál, a esa lectura con la opción elegida. */
  const entrarY = (i: number | null) => {
    const elegida = i === null ? 0 : (eleccion[lecturas[i]?.id ?? ""] ?? 0);
    return hrefEntrarConNext(lang, rutaLugarLectura(lang, { fecha: dia.fecha, misa: misa?.id, ...(i === null ? {} : { lectura: i + 1 }), ...(elegida > 0 ? { opcion: elegida + 1 } : {}) }));
  };
  const sinIdioma = lang === "en" && !hayTexto && lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.motivo?.codigo === "idioma-sin-texto"));

  return (
    <>
      <header>
        <h1 className="font-display text-2xl leading-[1.15] text-balance md:text-4xl">{dia.celebracion.nombre}</h1>
        <p className="lectura-suave mt-1 flex flex-wrap items-center gap-x-3 text-[0.9375rem]">
          {rango ? <span>{rango}</span> : null}
          <span className="inline-flex items-center gap-2"><PuntoColor color={color} />{nombreDeColor(color, lang)}</span>
        </p>
        {dia.otrasCelebraciones.length > 0 ? <p className="lectura-suave mt-1 text-[0.9375rem]">{tx.tambien}: {dia.otrasCelebraciones.map((otra) => otra.nombre).join(". ")}</p> : null}
        {dia.notas.map((nota) => <p key={nota} className="lectura-suave mt-1 text-[0.9375rem]">{nota}</p>)}
      </header>

      {dia.misas.length > 1 ? (
        <div role="group" aria-label={tx.misas} className="mt-1 flex flex-wrap gap-x-4">
          {dia.misas.map((item) => (
            <button key={item.id} type="button" className="lectura-opcion" aria-pressed={item.id === misa?.id} onClick={() => { setMisaId(item.id); setEleccion({}); }}>
              {item.nombre}
            </button>
          ))}
        </div>
      ) : null}

      {bloqueo ? <div className="mt-4"><AvisoCuenta motivo={bloqueo} lang={lang} onReintentar={onReintentar} registro={entrarY(visible > 0 ? visible : null)} /></div> : null}
      {sinIdioma ? <p className="mt-4"><Link className="lectura-boton" href={`/es/lecturas?fecha=${dia.fecha}`}>{tx.leerEnEspanol}</Link></p> : null}

      {vacia ? <p className="mt-6 max-w-[62ch] text-lg" data-estado="no-disponible">{vacia}</p> : null}
      {lecturas.length > 0 ? <nav aria-label={tx.indice} className="lectura-indice -mx-4 mt-2 md:-mx-8 md:mt-3">
        <div ref={fila} className="lectura-fila" onScroll={medir}>
          {rotulos.map((rotulo, i) => (
            <button key={`${rotulo}-${i}`} type="button" className="lectura-boton" aria-current={i === visible ? "true" : undefined} onClick={() => irALectura(i)}>{rotulo}</button>
          ))}
        </div>
        {/* Para el ratón y el dedo. Con teclado o lector de pantalla las pestañas ya se recorren una a una. */}
        {(["antes", "despues"] as const).map((lado) => (
          <button key={lado} type="button" tabIndex={-1} aria-hidden="true" className="lectura-mas" data-lado={lado} hidden={!lados[lado]} onClick={() => mover(lado)}>
            {lado === "antes" ? <ChevronLeft className="size-5" strokeWidth={1.75} /> : <ChevronRight className="size-5" strokeWidth={1.75} />}
          </button>
        ))}
      </nav> : null}

      {lecturas.map((lectura, i) => (
        <Lectura
          key={lectura.id}
          lectura={lectura}
          indice={i}
          elegida={eleccion[lectura.id] ?? 0}
          lang={lang}
          tamano={tamano}
          entrar={entrarY(i)}
          onElegir={(opcion) => setEleccion((previa) => elegirOpcion(lecturas, previa, lectura.id, opcion))}
          anterior={rotulos[i - 1]}
          siguiente={rotulos[i + 1]}
        />
      ))}
      {hayTexto && dia.credito ? <p data-testid="aviso-fuente" className="lectura-suave mt-6 max-w-[62ch] text-sm">{textosPanel(lang).avisoTorresAmat}</p> : null}
    </>
  );
}

function Lectura({ lectura, indice, elegida, lang, tamano, entrar, onElegir, anterior, siguiente }: { lectura: LecturaServida; indice: number; elegida: number; lang: IdiomaLectura; tamano: number; entrar: string; onElegir: (opcion: number) => void; anterior?: string; siguiente?: string }) {
  const tx = textosLectura(lang);
  const opcion = lectura.opciones[elegida] ?? lectura.opciones[0];
  const nombre = nombreDeLectura(lectura.tipo, lang);
  const motivo = opcion?.motivo ?? lectura.motivo;
  return (
    <section id={idSeccion(indice)} aria-labelledby={`${idSeccion(indice)}-titulo`} className="lectura-seccion pt-5 pb-6" data-lectura={lectura.tipo}>
      <h2 id={`${idSeccion(indice)}-titulo`} tabIndex={-1} className="outline-none">
        <span className="lectura-rotulo block">{nombre}</span>
        {opcion ? <span className="font-display block text-2xl leading-tight">{opcion.referencia}</span> : null}
      </h2>
      {lectura.opciones.length > 1 ? (
        <div role="group" aria-label={`${tx.opciones}. ${nombre}`} className="flex flex-wrap gap-x-4">
          {lectura.opciones.map((item, i) => (
            <button key={`${item.audioId}-${i}`} type="button" className="lectura-opcion" aria-label={`${nombreDeOpcion(item, lang)}: ${item.referencia}`} aria-pressed={item === opcion} onClick={() => onElegir(i)}>
              {nombreDeOpcion(item, lang)}{item === opcion ? null : `: ${item.referencia}`}
            </button>
          ))}
        </div>
      ) : null}
      {opcion?.versiculos ? (
        <>
          {opcion.numeracionDistinta ? <p className="lectura-suave mt-1 text-sm">{tx.numeracion}</p> : null}
          {opcion.otraRecension ? <p className="lectura-suave mt-1 text-sm">{tx.recension}</p> : null}
          <div className="mt-3"><Versiculos versiculos={opcion.versiculos} audio={opcion.audio} lang={lang} tamano={tamano} /></div>
        </>
      ) : opcion?.estado === "bloqueada" && motivo?.codigo === "sin-sesion" ? (
        <p className="mt-1" data-estado="bloqueada">
          <Link href={entrar} className="lectura-opcion inline-flex items-center" aria-label={`${tx.registroLectura}: ${opcion.referencia}`}>{tx.registroLectura}</Link>
        </p>
      ) : (
        <p className="lectura-suave mt-3" data-estado={opcion?.estado ?? lectura.estado}>{opcion?.estado === "bloqueada" ? tx.bloqueada : (motivo?.texto ?? tx.noDisponible)}</p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {opcion ? <EnlacesEscuchar episodios={entradasDeAudio(opcion.episodios, opcion.versiculos)} abierto={Boolean(opcion.versiculos)} cerrados={opcion.audioCerrado} lang={lang} nombre={opcion.referencia} /> : null}
        {anterior ? <button type="button" className="lectura-boton" aria-label={`${tx.lecturaAnterior}: ${anterior}`} onClick={() => irALectura(indice - 1)}>← {anterior}</button> : null}
        {siguiente ? <button type="button" className="lectura-boton" aria-label={`${tx.lecturaSiguiente}: ${siguiente}`} onClick={() => irALectura(indice + 1)}>{siguiente} →</button> : null}
      </div>
    </section>
  );
}

/** Hacia dónde queda índice por ver, para enseñar la flecha de ese lado. `clave` cambia cuando cambian las pestañas. */
function useFila(clave: string) {
  const fila = useRef<HTMLDivElement>(null);
  const [lados, setLados] = useState({ antes: false, despues: false });
  const medir = useCallback(() => {
    const caja = fila.current;
    if (!caja) return;
    const antes = caja.scrollLeft > 4;
    const despues = caja.scrollLeft + caja.clientWidth < caja.scrollWidth - 4;
    setLados((previos) => (previos.antes === antes && previos.despues === despues ? previos : { antes, despues }));
  }, []);
  useEffect(() => {
    if (!fila.current || typeof ResizeObserver === "undefined") return;
    // Avisa también al empezar a observar, así que hace la primera medida.
    const observador = new ResizeObserver(medir);
    observador.observe(fila.current);
    for (const pestana of fila.current.children) observador.observe(pestana);
    return () => observador.disconnect();
  }, [clave, medir]);
  const mover = (lado: "antes" | "despues") => {
    const caja = fila.current;
    caja?.scrollBy({ left: caja.clientWidth * (lado === "antes" ? -0.6 : 0.6), behavior: sinMovimiento() ? "auto" : "smooth" });
  };
  return { fila, lados, medir, mover };
}

/** Lectura que se está viendo, para marcarla en el índice. */
function useLecturaVisible(clave: string, total: number): number {
  const [visible, setVisible] = useState({ clave, i: 0 });
  const vistas = useRef(new Set<number>());
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    vistas.current = new Set();
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          const i = Number(entrada.target.id.slice("lectura-".length)) - 1;
          if (entrada.isIntersecting) vistas.current.add(i);
          else vistas.current.delete(i);
        }
        if (vistas.current.size > 0) setVisible({ clave, i: Math.max(...vistas.current) });
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    for (let i = 0; i < total; i += 1) {
      const seccion = document.getElementById(idSeccion(i));
      if (seccion) observador.observe(seccion);
    }
    return () => observador.disconnect();
  }, [clave, total]);
  const actual = visible.clave === clave ? visible.i : 0;
  useEffect(() => {
    // Mueve solo la fila del índice. scrollIntoView arrastraría también la página.
    const boton = document.querySelector<HTMLElement>('.lectura-indice [aria-current="true"]');
    const fila = boton?.parentElement;
    if (boton && fila && typeof fila.scrollTo === "function") fila.scrollTo({ left: boton.offsetLeft - fila.clientWidth / 2 + boton.clientWidth / 2 });
  }, [actual, clave]);
  return actual;
}
