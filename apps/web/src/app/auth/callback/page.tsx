"use client";

import { AUTH_URLS, destinoTrasEntrar } from "@audite/domain";
import { useEffect } from "react";
import { completarCallback } from "@/lib/auth-callback";
import { migrarWeb, supabaseWeb } from "@/lib/auth-web";
import { medir } from "@/lib/medicion";
import { CLAVE_VUELTA } from "@/lib/vuelta-entrar";

export default function Page() {
  useEffect(() => {
    void (async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      await completarCallback(supabaseWeb(), code, {
        consentimiento: window.localStorage.getItem("audite.marketing.v1") === "1",
        idioma: document.documentElement.lang || "es",
        medir,
      });
      await migrarWeb();
      let vuelta: string | null = null;
      try {
        vuelta = window.localStorage.getItem(CLAVE_VUELTA);
        window.localStorage.removeItem(CLAVE_VUELTA);
      } catch {
        vuelta = null;
      }
      window.location.replace(destinoTrasEntrar(vuelta));
    })();
  }, []);
  return <main className="grid min-h-dvh place-items-center bg-[#100E0C] text-[#F4ECE2]"><p className="font-display text-3xl">{AUTH_URLS.sitio}</p></main>;
}
