import { COLOR_HEX, fechaLarga, nombreDeColor, textosLectura, type EvangelioDelDia } from "@audite/domain";
import Link from "next/link";

/** Acceso a las lecturas desde la portada. Solo celebración, color y cita: no lleva texto bíblico. */
export function TarjetaEvangelio({ evangelio, lang }: { evangelio: EvangelioDelDia; lang: string }) {
  const ui = lang === "en" ? "en" : "es";
  const tx = textosLectura(ui);
  return (
    <section aria-labelledby="evangelio-del-dia" className="mx-auto w-full max-w-6xl px-5 pt-10 md:px-8" data-evangelio={evangelio.fecha}>
      <Link href={`/${lang}/lecturas`} className="group grid gap-5 rounded-3xl border border-[#2E2924] bg-[#1B1815] p-6 hover:border-[#C9A96E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E0C48A] md:grid-cols-[1fr_auto] md:items-center md:p-8">
        <div className="min-w-0">
          <h2 id="evangelio-del-dia" className="t-rotulo text-[#E0C48A]">{tx.evangelioDelDia}</h2>
          {evangelio.referencia ? <p className="mt-4 text-sm font-semibold tracking-[0.12em] uppercase">{evangelio.referencia}</p> : null}
          <p className="font-display mt-1 text-3xl leading-tight text-balance md:text-4xl">{evangelio.celebracion}</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[#B7AB9C]">
            <span className="inline-block first-letter:uppercase">{fechaLarga(evangelio.fecha, ui)}</span>
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="size-3 rounded-full border border-current" style={{ background: COLOR_HEX[evangelio.color] }} />
              {nombreDeColor(evangelio.color, ui)}
            </span>
          </p>
        </div>
        <span className="inline-flex min-h-12 items-center justify-self-start rounded-full border border-[#F4ECE2]/30 px-6 font-semibold group-hover:bg-[#F4ECE2]/10">{tx.leerLecturas}</span>
      </Link>
    </section>
  );
}
