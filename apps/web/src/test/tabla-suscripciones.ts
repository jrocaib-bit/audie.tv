/** `subscription_status` en memoria, con lo que usa el código de compras: filtros, clave primaria e índice único de Apple. */
type Fila = Record<string, unknown> & { user_id: string };

export function tablaSuscripciones() {
  const filas = new Map<string, Fila>();
  const control = { fallo: false, escrituras: 0, antesDeEscribir: null as null | (() => void) };
  const duplicada = { code: "23505", message: "duplicate key" };
  const chocaCon = (userId: string, fila: Record<string, unknown>) =>
    fila.original_transaction_id != null && [...filas.values()].some((f) => f.user_id !== userId && f.original_transaction_id === fila.original_transaction_id);

  function consulta(accion: "leer" | "cambiar" | "crear", datos: Record<string, unknown> = {}) {
    const filtros: [string, unknown][] = [];
    const cumplen = () => [...filas.values()].filter((f) => filtros.every(([c, v]) => f[c] === v));
    const ejecutar = () => {
      if (control.fallo) return { data: null, error: { code: "XX000", message: "caída" } };
      if (accion === "leer") return { data: cumplen().map((f) => ({ ...f })), error: null };
      const antes = control.antesDeEscribir;
      control.antesDeEscribir = null;
      antes?.();
      if (accion === "crear") {
        const fila = datos as Fila;
        if (filas.has(fila.user_id) || chocaCon(fila.user_id, fila)) return { data: null, error: duplicada };
        filas.set(fila.user_id, { ...fila });
        control.escrituras += 1;
        return { data: [{ ...fila }], error: null };
      }
      const objetivo = cumplen();
      if (objetivo.some((f) => chocaCon(f.user_id, datos))) return { data: null, error: duplicada };
      for (const f of objetivo) Object.assign(f, datos);
      control.escrituras += objetivo.length;
      return { data: objetivo.map((f) => ({ ...f })), error: null };
    };
    const cadena = {
      select: () => cadena,
      eq: (columna: string, valor: unknown) => (filtros.push([columna, valor]), cadena),
      maybeSingle: async () => {
        const r = ejecutar();
        return r.error ? r : { data: r.data![0] ?? null, error: null };
      },
      then: (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(ejecutar()).then(ok, mal),
    };
    return cadena;
  }

  return {
    control,
    fila: (userId: string) => filas.get(userId),
    poner(userId: string, datos: Record<string, unknown> = {}) {
      filas.set(userId, {
        user_id: userId, status: "none", updated_at: "2026-12-01T00:00:00+00:00", source: null, product_id: null, original_transaction_id: null,
        latest_transaction_id: null, expires_at: null, environment: null, revoked_at: null, auto_renew_status: null, ...datos,
      });
    },
    vaciar() {
      filas.clear();
      Object.assign(control, { fallo: false, escrituras: 0, antesDeEscribir: null });
    },
    from: (tabla: string) => {
      if (tabla !== "subscription_status") throw new Error(`tabla inesperada: ${tabla}`);
      return { select: () => consulta("leer"), update: (d: Record<string, unknown>) => consulta("cambiar", d), insert: (d: Record<string, unknown>) => consulta("crear", d) };
    },
  };
}
