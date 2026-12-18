/**
 * Reloj de reproducción: la posición cambia 4 veces por segundo. Va aparte del contexto de la biblioteca
 * para que solo se repinte lo que enseña el tiempo (barra, mini reproductor, texto sincronizado).
 * Sin React para poder probarlo con vitest.
 */
export type Reloj = {
  get: () => number;
  set: (segundos: number) => void;
  subscribe: (aviso: () => void) => () => void;
};

export function crearReloj(inicial = 0): Reloj {
  let valor = inicial;
  const avisos = new Set<() => void>();
  return {
    get: () => valor,
    set: (segundos) => {
      if (segundos === valor) return;
      valor = segundos;
      for (const aviso of [...avisos]) aviso();
    },
    subscribe: (aviso) => {
      avisos.add(aviso);
      return () => {
        avisos.delete(aviso);
      };
    },
  };
}
