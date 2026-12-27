"use client";

import { dentroDeRango, diasCortos, fechaLarga, nombreDeMes, semanasDelMes, sumarMeses, textosLectura, type RangoFechas } from "@audite/domain";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { IdiomaLectura } from "./piezas";

/** Mes completo. Se abre en el mes de la fecha elegida y deja fuera lo que no tiene lecturas. */
export function Calendario({ fecha, hoy, rango, lang, onElegir }: { fecha: string; hoy: string; rango: RangoFechas; lang: IdiomaLectura; onElegir: (fecha: string) => void }) {
  const tx = textosLectura(lang);
  const [mes, setMes] = useState(fecha.slice(0, 7));
  const cortos = diasCortos(lang);
  return (
    <div role="group" aria-label={tx.calendario} className="mt-4 max-w-md rounded-2xl border p-3" style={{ borderColor: "var(--l-borde)" }}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.mesAnterior} disabled={mes <= rango.desde.slice(0, 7)} onClick={() => setMes(sumarMeses(mes, -1))}>
          <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </button>
        <p aria-live="polite" className="lectura-fecha font-display text-xl">{nombreDeMes(mes, lang)}</p>
        <button type="button" className="lectura-boton lectura-redondo" aria-label={tx.mesSiguiente} disabled={mes >= rango.hasta.slice(0, 7)} onClick={() => setMes(sumarMeses(mes, 1))}>
          <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </button>
      </div>
      <div aria-hidden="true" className="lectura-suave mt-2 grid grid-cols-7 text-center text-xs">
        {cortos.map((dia) => <span key={dia}>{dia}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7">
        {semanasDelMes(mes).flat().map((dia, i) =>
          dia === null ? (
            <span key={`hueco-${i}`} />
          ) : (
            <button
              key={dia}
              type="button"
              disabled={!dentroDeRango(dia, rango)}
              aria-label={dia === hoy ? `${fechaLarga(dia, lang)}. ${tx.hoy}` : fechaLarga(dia, lang)}
              aria-current={dia === fecha ? "true" : undefined}
              onClick={() => onElegir(dia)}
              className="lectura-boton min-w-0 border-transparent px-0 tabular-nums"
              style={dia === hoy && dia !== fecha ? { borderColor: "var(--l-numero)" } : undefined}
            >
              {Number(dia.slice(8))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
