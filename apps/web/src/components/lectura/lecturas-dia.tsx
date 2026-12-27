"use client";

import {
  acotarFecha,
  bloqueoDeMisa,
  dentroDeRango,
  diasCortos,
  elegirOpcion,
  estadoDeDia,
  fechaLarga,
  fechaPedida,
  fechaSinDia,
  misaInicial,
  motivoDeMisaVacia,
  nombreDeColor,
  nombreDeLectura,
  nombreDeOpcion,
  nombreDeRango,
  rotulosDelIndice,
  rutaLecturas,
  semanaDe,
  sumarDias,
  textosLectura,
  textosPanel,
  type Eleccion,
  type LecturaServida,
  type LecturasDelDia,
  type RangoFechas,
} from "@audite/domain";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePreferenciasTexto } from "@/lib/texto/preferencias";
import { Calendario } from "./calendario";
import { Aviso, AvisoCuenta, ControlesTexto, EnlacesEscuchar, PuntoColor, Versiculos, estiloLectura, useCarga, type IdiomaLectura } from "./piezas";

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
  const semana = semanaDe(fecha);
  const cortos = diasCortos(lang);

  /** La fecha vive en la dirección: se puede recargar, compartir y volver atrás. */
  const irADia = (dia: string) => {
    setCalendario(false);
    const nuevos = new URLSearchParams(parametros.toString());
    nuevos.set("fecha", dia);
    window.history.pushState(null, "", `?${nuevos.toString()}`);
  };
  const irASemana = (delta: number) => irADia(acotarFecha(sumarDias(fecha, delta), rango));

  return (
    <main id="contenido" className="lectura" data-modo={modo} style={estiloLectura(modo)}>
      <div className="mx-auto w-full max-w-3xl px-5 pt-8 pb-28 md:px-8 md:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="lectura-rotulo">{tx.lecturasDelDia}</p>
          <ControlesTexto lang={lang} tamano={tamano} modo={modo} onTamano={cambiarTamano} onModo={alternarModo} />
        </div>

        <nav aria-label={tx.dias} className="mt-5 flex items-center gap-1">
          <button type="button" className="lectura-boton lectura-redondo hidden border-transparent sm:inline-flex" aria-label={tx.semanaAnterior} disabled={!dentroDeRango(sumarDias(semana[0]!, -1), rango)} onClick={() => irASemana(-7)}>
            <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
          <ol className="grid min-w-0 flex-1 grid-cols-7 gap-1">
            {semana.map((dia, i) => (
              <li key={dia}>
                <button
                  type="button"
                  className="lectura-boton h-16 w-full min-w-0 flex-col gap-1 border-transparent px-0"
                  disabled={!dentroDeRango(dia, rango)}
                  aria-label={dia === hoy ? `${fechaLarga(dia, lang)}. ${tx.hoy}` : fechaLarga(dia, lang)}
                  aria-current={dia === fecha ? "true" : undefined}
                  onClick={() => irADia(dia)}
                  style={{ borderRadius: "1rem", ...(dia === hoy && dia !== fecha ? { borderColor: "var(--l-numero)" } : {}) }}
                >
                  <span className="text-xs">{cortos[i]}</span>
                  <span className="text-lg tabular-nums">{Number(dia.slice(8))}</span>
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="lectura-boton lectura-redondo hidden border-transparent sm:inline-flex" aria-label={tx.semanaSiguiente} disabled={!dentroDeRango(sumarDias(semana[6]!, 1), rango)} onClick={() => irASemana(7)}>
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
        </nav>
        <div className="mt-3 flex flex-wrap items-center gap-1 sm:gap-2">
          <button type="button" className="lectura-boton lectura-redondo sm:hidden" aria-label={tx.semanaAnterior} disabled={!dentroDeRango(sumarDias(semana[0]!, -1), rango)} onClick={() => irASemana(-7)}>
            <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
          <button type="button" className="lectura-boton lectura-redondo sm:hidden" aria-label={tx.semanaSiguiente} disabled={!dentroDeRango(sumarDias(semana[6]!, 1), rango)} onClick={() => irASemana(7)}>
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
          <button type="button" className="lectura-boton" aria-expanded={calendario} onClick={() => setCalendario((abierto) => !abierto)}>
            <CalendarDays aria-hidden="true" className="size-4" strokeWidth={1.5} />
            {calendario ? tx.cerrarCalendario : tx.calendario}
          </button>
          {fecha !== hoy && dentroDeRango(hoy, rango) ? <button type="button" className="lectura-boton" aria-label={tx.volverHoy} onClick={() => irADia(hoy)}>{tx.hoy}</button> : null}
        </div>
        {calendario ? <Calendario key={`mes-${fecha}`} fecha={fecha} hoy={hoy} rango={rango} lang={lang} onElegir={irADia} /> : null}

        <p className="lectura-fecha lectura-suave mt-8" data-fecha={fecha}>{fechaLarga(fecha, lang)}</p>
        {estado === null ? <p role="status" className="lectura-suave min-h-[60vh] pt-6 text-lg">{tx.cargando}</p> : null}
        {estado?.tipo === "error" || estado?.tipo === "apagado" ? <Aviso accion={tx.reintentar} onAccion={reintentar}>{tx.error}</Aviso> : null}
        {estado?.tipo === "fuera-de-rango" ? (
          <Aviso accion={tx.irA(fechaSinDia(acotarFecha(fecha, estado.rango), lang))} onAccion={() => irADia(acotarFecha(fecha, estado.rango))}>
            {tx.fueraDeRango(fechaSinDia(estado.rango.desde, lang), fechaSinDia(estado.rango.hasta, lang))}
          </Aviso>
        ) : null}
        {estado?.tipo === "listo" ? <Dia key={`dia-${estado.dia.fecha}`} dia={estado.dia} lang={lang} tamano={tamano} onReintentar={reintentar} /> : null}
      </div>
    </main>
  );
}

function Dia({ dia, lang, tamano, onReintentar }: { dia: LecturasDelDia; lang: IdiomaLectura; tamano: number; onReintentar: () => void }) {
  const tx = textosLectura(lang);
  const [misaId, setMisaId] = useState(() => misaInicial(dia.misas)?.id ?? "");
  const [eleccion, setEleccion] = useState<Eleccion>({});
  const misa = dia.misas.find((item) => item.id === misaId) ?? dia.misas[0];
  const rango = nombreDeRango(dia.celebracion.rango, lang);
  const color = misa?.color ?? dia.color;
  const vacia = misa ? motivoDeMisaVacia(misa) : null;
  const lecturas = vacia ? [] : (misa?.lecturas ?? []);
  const rotulos = rotulosDelIndice(lecturas, lang);
  const visible = useLecturaVisible(`${dia.fecha}.${misaId}`, lecturas.length);
  const bloqueo = misa ? bloqueoDeMisa(misa) : null;
  const hayTexto = lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.versiculos));
  const sinIdioma = lang === "en" && !hayTexto && lecturas.some((lectura) => lectura.opciones.some((opcion) => opcion.motivo?.codigo === "idioma-sin-texto"));

  return (
    <>
      <header>
        <h1 className="font-display mt-1 text-4xl leading-[1.08] text-balance md:text-5xl">{dia.celebracion.nombre}</h1>
        <p className="lectura-suave mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          {rango ? <span>{rango}</span> : null}
          <span className="inline-flex items-center gap-2"><PuntoColor color={color} />{nombreDeColor(color, lang)}</span>
        </p>
        {dia.otrasCelebraciones.length > 0 ? <p className="lectura-suave mt-2">{tx.tambien}: {dia.otrasCelebraciones.map((otra) => otra.nombre).join(". ")}</p> : null}
        {dia.notas.map((nota) => <p key={nota} className="lectura-suave mt-2">{nota}</p>)}
      </header>

      {dia.misas.length > 1 ? (
        <div role="group" aria-label={tx.misas} className="mt-6 flex flex-wrap gap-2">
          {dia.misas.map((item) => (
            <button key={item.id} type="button" className="lectura-boton py-2 text-left whitespace-normal" aria-pressed={item.id === misa?.id} onClick={() => { setMisaId(item.id); setEleccion({}); }}>
              {item.nombre}
            </button>
          ))}
        </div>
      ) : null}

      {bloqueo ? <div className="mt-6"><AvisoCuenta motivo={bloqueo} lang={lang} onReintentar={onReintentar} /></div> : null}
      {sinIdioma ? <p className="mt-6"><Link className="lectura-boton" href={`/es/lecturas?fecha=${dia.fecha}`}>{tx.leerEnEspanol}</Link></p> : null}
      {hayTexto && dia.credito ? <p data-testid="aviso-fuente" className="lectura-suave mt-6 max-w-[62ch] text-sm">{textosPanel(lang).avisoTorresAmat}</p> : null}

      {vacia ? <p className="mt-8 max-w-[62ch] text-lg" data-estado="no-disponible">{vacia}</p> : null}
      {lecturas.length > 0 ? <nav aria-label={tx.indice} className="lectura-indice -mx-5 mt-6 px-5 py-3 md:-mx-8 md:px-8">
        <div className="lectura-fila">
          {rotulos.map((rotulo, i) => (
            <button key={`${rotulo}-${i}`} type="button" className="lectura-boton" aria-current={i === visible ? "true" : undefined} onClick={() => irALectura(i)}>{rotulo}</button>
          ))}
        </div>
      </nav> : null}

      {lecturas.map((lectura, i) => (
        <Lectura
          key={lectura.id}
          lectura={lectura}
          indice={i}
          elegida={eleccion[lectura.id] ?? 0}
          lang={lang}
          tamano={tamano}
          onElegir={(opcion) => setEleccion((previa) => elegirOpcion(lecturas, previa, lectura.id, opcion))}
          anterior={rotulos[i - 1]}
          siguiente={rotulos[i + 1]}
        />
      ))}
    </>
  );
}

function Lectura({ lectura, indice, elegida, lang, tamano, onElegir, anterior, siguiente }: { lectura: LecturaServida; indice: number; elegida: number; lang: IdiomaLectura; tamano: number; onElegir: (opcion: number) => void; anterior?: string; siguiente?: string }) {
  const tx = textosLectura(lang);
  const opcion = lectura.opciones[elegida] ?? lectura.opciones[0];
  const nombre = nombreDeLectura(lectura.tipo, lang);
  const motivo = opcion?.motivo ?? lectura.motivo;
  return (
    <section id={idSeccion(indice)} aria-labelledby={`${idSeccion(indice)}-titulo`} className="lectura-seccion pt-10" data-lectura={lectura.tipo}>
      <h2 id={`${idSeccion(indice)}-titulo`} tabIndex={-1} className="outline-none">
        <span className="lectura-rotulo block">{nombre}</span>
        {opcion ? <span className="font-display mt-1 block text-2xl leading-tight md:text-3xl">{opcion.referencia}</span> : null}
      </h2>
      {lectura.opciones.length > 1 ? (
        <div role="group" aria-label={`${tx.opciones}. ${nombre}`} className="mt-4 flex flex-wrap gap-2">
          {lectura.opciones.map((item, i) => (
            <button key={`${item.audioId}-${i}`} type="button" className="lectura-boton py-2 text-left whitespace-normal" aria-pressed={item === opcion} onClick={() => onElegir(i)}>
              {nombreDeOpcion(item, lang)}: {item.referencia}
            </button>
          ))}
        </div>
      ) : null}
      {opcion?.versiculos ? (
        <>
          {opcion.numeracionDistinta ? <p className="lectura-suave mt-3 text-sm">{tx.numeracion}</p> : null}
          {opcion.otraRecension ? <p className="lectura-suave mt-3 text-sm">{tx.recension}</p> : null}
          <div className="mt-5"><Versiculos versiculos={opcion.versiculos} audio={opcion.audio} lang={lang} tamano={tamano} /></div>
        </>
      ) : (
        <p className="lectura-suave mt-3" data-estado={opcion?.estado ?? lectura.estado}>{opcion?.estado === "bloqueada" ? tx.bloqueada : (motivo?.texto ?? tx.noDisponible)}</p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {opcion ? <EnlacesEscuchar episodios={opcion.episodios.map((id) => ({ id }))} abierto={Boolean(opcion.versiculos)} lang={lang} nombre={opcion.referencia} /> : null}
        {anterior ? <button type="button" className="lectura-boton" aria-label={`${tx.lecturaAnterior}: ${anterior}`} onClick={() => irALectura(indice - 1)}>← {anterior}</button> : null}
        {siguiente ? <button type="button" className="lectura-boton" aria-label={`${tx.lecturaSiguiente}: ${siguiente}`} onClick={() => irALectura(indice + 1)}>{siguiente} →</button> : null}
      </div>
    </section>
  );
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
