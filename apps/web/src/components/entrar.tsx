"use client";

import { esIdioma, textosAlta } from "@audite/domain";
import { obraDeEpisodio } from "@audite/content/obras";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/brand";
import { BotonApple, BotonGoogle } from "@/components/botones-alta";
import { ObraFoto } from "@/components/placa";
import { entrarCorreo, entrarOAuth } from "@/lib/auth-web";
import { medir } from "@/lib/medicion";
import { correoValido, rutaVueltaSegura } from "@audite/domain";
import { CLAVE_VUELTA } from "@/lib/vuelta-entrar";

export function Entrar({ lang, google = false }: { lang: string; google?: boolean }) {
  const copy = textosAlta(lang);
  const ui = esIdioma(lang) ? lang : "es";
  const obra = obraDeEpisodio("gn-01");
  const [correo, setCorreo] = useState("");
  const [estado, setEstado] = useState("");
  const [marketing, setMarketing] = useState(false);
  useEffect(() => {
    // Vuelta tras entrar: solo rutas internas de reto, de La sala o de libros (sin open redirect). Sobrevive al OAuth y al enlace por correo.
    const next = rutaVueltaSegura(new URLSearchParams(window.location.search).get("next"));
    try {
      if (next) localStorage.setItem(CLAVE_VUELTA, next);
    } catch {
      // Sin almacenamiento: se vuelve a /escuchar.
    }
  }, []);

  return (
    <main className="relative min-h-dvh bg-[#100E0C] text-[#F4ECE2]">
      <div className="absolute inset-x-0 top-0 h-[52svh] overflow-hidden">
        {obra ? <ObraFoto obra={obra} priority className="h-full w-full" /> : null}
        <div className="absolute inset-0 bg-gradient-to-b from-[#100E0C]/25 via-[#100E0C]/55 to-[#100E0C]" />
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-16 pb-8">
        <Wordmark locale={ui} tono="blanco" className="h-8 w-auto" />
        <h1 className="font-display mt-8 max-w-sm text-5xl leading-[0.95]">{copy.titulo}</h1>
        <div className="mt-auto grid gap-3 pt-16">
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#B7AB9C]">
            <input type="checkbox" checked={marketing} onChange={(event) => { setMarketing(event.target.checked); localStorage.setItem("audite.marketing.v1", event.target.checked ? "1" : "0"); }} />
            {ui === "en" ? "Receive Audite emails" : "Recibir correos de Audite"}
          </label>
          <BotonApple etiqueta={copy.apple} onClick={() => { localStorage.setItem("audite.marketing.v1", marketing ? "1" : "0"); medir("signup_started", { proveedor: "apple" }); medir("cta_clicked", { form_id: "alta_entrar", cta_id: "alta_apple", ubicacion: "entrar", idioma: lang, plataforma: "web", metodo: "apple", opt_in_correo: marketing }); void entrarOAuth("apple").catch(() => setEstado("")); }} />
          {google ? <BotonGoogle etiqueta={copy.google} onClick={() => { medir("signup_started", { proveedor: "google" }); medir("cta_clicked", { form_id: "alta_entrar", cta_id: "alta_google", ubicacion: "entrar", idioma: lang, plataforma: "web", metodo: "google", opt_in_correo: marketing }); void entrarOAuth("google").catch(() => setEstado("")); }} /> : null}
          <div className="flex items-center gap-3 py-1 text-sm text-[#B7AB9C]">
            <span className="h-px flex-1 bg-[#2E2924]" />
            {copy.o}
            <span className="h-px flex-1 bg-[#2E2924]" />
          </div>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!correoValido(correo)) return;
              localStorage.setItem("audite.marketing.v1", marketing ? "1" : "0");
              medir("signup_started", { proveedor: "correo" });
              medir("cta_clicked", { form_id: "alta_entrar", cta_id: "alta_magic_link", ubicacion: "entrar", idioma: lang, plataforma: "web", metodo: "correo", opt_in_correo: marketing });
              medir("form_submitted", { form_id: "alta_entrar", cta_id: "alta_magic_link", ubicacion: "entrar", idioma: lang, plataforma: "web", metodo: "correo", opt_in_correo: marketing });
              void entrarCorreo(correo).then(() => setEstado(copy.listo)).catch(() => setEstado(""));
            }}
          >
            <input
              type="email"
              required
              value={correo}
              aria-label={copy.correo}
              placeholder={copy.correo}
              onChange={(event) => setCorreo(event.target.value)}
              className="h-12 w-full min-w-0 rounded-full border border-[#2E2924] bg-[#1B1815] px-5 focus:border-[#E0C48A] focus:outline-none"
            />
            <button type="submit" className="inline-flex h-12 items-center justify-center rounded-full border border-[#E0C48A] text-[#E0C48A] hover:bg-[#E0C48A]/10">
              {copy.enviar}
            </button>
          </form>
          {estado ? <p className="text-center text-sm text-[#C9A96E]">{estado}</p> : null}
          <p className="mt-2 flex justify-center gap-4 text-xs text-[#B7AB9C]">
            <Link href={`/${lang}/condiciones`} className="inline-flex min-h-11 items-center">{copy.condiciones}</Link>
            <Link href={`/${lang}/privacidad`} className="inline-flex min-h-11 items-center">{copy.privacidad}</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
