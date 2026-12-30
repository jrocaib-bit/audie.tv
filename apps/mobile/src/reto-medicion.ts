import { alternarDiaReto, type ProgresoReto, type PropsDe } from "@audite/domain";

/** Progreso de retos guardado en el móvil (misma forma que en la web). Sin React Native: se prueba con Vitest. */
export const CLAVE_RETOS_APP = "audite.retos.v1";

export type RetosGuardados = Record<string, ProgresoReto>;

export type EventoReto =
  | { nombre: "challenge_started"; props: PropsDe["challenge_started"] }
  | { nombre: "challenge_day_completed"; props: PropsDe["challenge_day_completed"] }
  | { nombre: "challenge_completed"; props: PropsDe["challenge_completed"] };

export type PasoMedible = { dia: number; episodio?: string };

type Resultado = { guardado: RetosGuardados; eventos: EventoReto[] };

/** Empezar: la primera vez crea el progreso y emite `challenge_started`; si ya estaba empezado, nada. */
export function empezarRetoApp(guardado: RetosGuardados, retoId: string): Resultado {
  if (guardado[retoId]) return { guardado, eventos: [] };
  return { guardado: { ...guardado, [retoId]: { hechos: [], fechas: [] } }, eventos: [{ nombre: "challenge_started", props: { reto_id: retoId } }] };
}

/**
 * Alterna un día con `alternarDiaReto`. Solo al pasar de pendiente a hecho emite `challenge_day_completed`
 * (y `challenge_completed` si con él quedan todos los pasos); desmarcar no emite nada.
 */
export function marcarDiaRetoApp(guardado: RetosGuardados, retoId: string, paso: PasoMedible, totalPasos: number, hoy: string): Resultado {
  const r = alternarDiaReto(guardado[retoId], paso.dia, totalPasos, hoy);
  const eventos: EventoReto[] = [];
  if (r.nuevo) eventos.push({ nombre: "challenge_day_completed", props: { reto_id: retoId, dia: paso.dia, episode_id: paso.episodio ?? "" } });
  if (r.completado) eventos.push({ nombre: "challenge_completed", props: { reto_id: retoId } });
  return { guardado: { ...guardado, [retoId]: r.progreso }, eventos };
}

/**
 * En la app un día queda hecho al completar su episodio. Marca solo los días recién completados de un reto
 * ya empezado; los que ya estaban marcados no se tocan (repetir un episodio no vuelve a emitir).
 */
export function sincronizarRetoApp(guardado: RetosGuardados, retoId: string, pasos: readonly PasoMedible[], completado: (episodio?: string) => boolean, hoy: string): Resultado {
  if (!guardado[retoId]) return { guardado, eventos: [] };
  let actual = guardado;
  const eventos: EventoReto[] = [];
  for (const paso of pasos) {
    if (!completado(paso.episodio) || actual[retoId]?.hechos.includes(paso.dia)) continue;
    const r = marcarDiaRetoApp(actual, retoId, paso, pasos.length, hoy);
    actual = r.guardado;
    eventos.push(...r.eventos);
  }
  return { guardado: actual, eventos };
}

type MedirReto = {
  (nombre: "challenge_started", props: PropsDe["challenge_started"]): void;
  (nombre: "challenge_day_completed", props: PropsDe["challenge_day_completed"]): void;
  (nombre: "challenge_completed", props: PropsDe["challenge_completed"]): void;
};

export function emitirEventosReto(eventos: readonly EventoReto[], medir: MedirReto): void {
  for (const evento of eventos) {
    if (evento.nombre === "challenge_started") medir(evento.nombre, evento.props);
    else if (evento.nombre === "challenge_day_completed") medir(evento.nombre, evento.props);
    else medir(evento.nombre, evento.props);
  }
}
