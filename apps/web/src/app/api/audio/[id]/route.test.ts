import { beforeEach, describe, expect, it, vi } from "vitest";

const doble = vi.hoisted(() => ({
  email: "ana@audite.tv" as string | undefined,
  status: "none" as string | null,
  anonima: false,
  metadatos: {} as Record<string, unknown>,
  fallo: null as "error" | "excepcion" | null,
  consultas: 0,
  signedUrl: "https://cdn.example/audio.mp3",
  firmaError: null as { message: string } | null,
  userError: null as { message: string } | null,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({
        data: { user: doble.userError ? null : { id: "usuario-1", email: doble.email, is_anonymous: doble.anonima, user_metadata: doble.metadatos } },
        error: doble.userError,
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            doble.consultas += 1;
            if (doble.fallo === "excepcion") throw new Error("sin red");
            // Con error, el dato no vale aunque diga active.
            return { data: doble.status === null ? null : { status: doble.status }, error: doble.fallo ? { message: "caída" } : null };
          },
        }),
      }),
    }),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: doble.firmaError ? null : { signedUrl: doble.signedUrl }, error: doble.firmaError }),
      }),
    },
    rpc: async () => ({ data: true, error: null }),
  }),
}));

import { GET } from "./route";

function pedir(id: string, token?: string) {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return GET(new Request(`http://audite.test/api/audio/${id}`, { headers }), { params: Promise.resolve({ id }) });
}

describe("ruta de audio", () => {
  beforeEach(() => {
    doble.email = "ana@audite.tv";
    Object.assign(doble, { status: "none", anonima: false, metadatos: {}, fallo: null, consultas: 0 });
    doble.firmaError = null;
    doble.userError = null;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://qdjowihivtqoelurvyke.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "super-secret-key";
    process.env.AUDIO_ACCESO = "internos";
    process.env.AUDIO_EMAILS_PERMITIDOS = "ana@audite.tv";
    process.env.AUDIO_GRATIS = "gn-01";
  });

  it("responde 404 si el episodio no está listo", async () => {
    const respuesta = await pedir("nm-01", "token");
    expect(respuesta.status).toBe(404);
  });

  it("responde 401 sin sesión cuando el episodio no es gratis", async () => {
    const respuesta = await pedir("gn-02");
    expect(respuesta.status).toBe(401);
  });

  it("deja oír Adviento entero sin suscripción", async () => {
    process.env.AUDIO_GRATIS = "";
    process.env.AUDIO_ACCESO = "suscripcion";
    const respuesta = await pedir("is-02");
    expect(respuesta.status).toBe(200);
  });

  it("deja oír un episodio gratis sin sesión", async () => {
    const respuesta = await pedir("gn-01");
    expect(respuesta.status).toBe(200);
    const cuerpo = await respuesta.json() as { url: string; expira: number };
    expect(cuerpo.url).toBe("https://cdn.example/audio.mp3");
    expect(cuerpo.expira).toBeGreaterThan(Date.now());
    expect(respuesta.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(cuerpo)).not.toContain("super-secret-key");
  });

  it("responde 403 si el correo no está en la lista de internos", async () => {
    doble.email = "otra@audite.tv";
    const respuesta = await pedir("gn-02", "token");
    expect(respuesta.status).toBe(403);
  });

  describe("internos: lista o suscripción activa", () => {
    it("un interno escucha sin suscripción aunque su lectura falle, porque ni se consulta", async () => {
      for (const fallo of [null, "error", "excepcion"] as const) {
        doble.fallo = fallo;
        expect((await pedir("gn-02", "token")).status, String(fallo)).toBe(200);
      }
      expect(doble.consultas).toBe(0);
    });

    it("con status active se escucha sin estar en la lista, también con la lista vacía", async () => {
      Object.assign(doble, { email: "otra@audite.tv", status: "active" });
      expect((await pedir("gn-02", "token")).status).toBe(200);
      process.env.AUDIO_EMAILS_PERMITIDOS = "";
      expect((await pedir("gn-02", "token")).status).toBe(200);
    });

    it("cualquier otro estado, o ninguna fila, da 403 aunque user_metadata diga active", async () => {
      Object.assign(doble, { email: "otra@audite.tv", metadatos: { status: "active", subscription_status: "active", premium: true } });
      for (const status of ["none", "pending", "inactive", "trialing", "ACTIVE", "", null]) {
        doble.status = status;
        const respuesta = await pedir("gn-02", "token");
        expect(respuesta.status, String(status)).toBe(403);
        expect(await respuesta.json()).toEqual({ error: "sin-permiso" });
      }
    });

    it("si falla la consulta no se abre por Premium", async () => {
      Object.assign(doble, { email: "otra@audite.tv", status: "active" });
      for (const fallo of ["error", "excepcion"] as const) {
        doble.fallo = fallo;
        expect((await pedir("gn-02", "token")).status, fallo).toBe(403);
      }
    });

    it("sin token, con un token que no vale o con cuenta anónima, active no abre nada", async () => {
      doble.status = "active";
      expect((await pedir("gn-02")).status).toBe(401);
      doble.userError = { message: "jwt" };
      expect((await pedir("gn-02", "token")).status).toBe(401);
      Object.assign(doble, { userError: null, email: undefined, anonima: true });
      expect((await pedir("gn-02", "token")).status).toBe(403);
    });
  });

  it("un modo vacío o desconocido niega a todos, incluso a un interno con active", async () => {
    doble.status = "active";
    for (const modo of ["", "todos", "active"]) {
      process.env.AUDIO_ACCESO = modo;
      expect((await pedir("gn-02", "token")).status, modo).toBe(403);
    }
  });

  it("en modo suscripcion la lista interna no cuenta", async () => {
    process.env.AUDIO_ACCESO = "suscripcion";
    expect((await pedir("gn-02", "token")).status).toBe(403);
    doble.status = "active";
    expect((await pedir("gn-02", "token")).status).toBe(200);
  });

  it("firma una hora cuando el correo está permitido", async () => {
    const respuesta = await pedir("gn-02", "token");
    expect(respuesta.status).toBe(200);
    const cuerpo = await respuesta.json() as { url: string };
    expect(cuerpo.url).toBe("https://cdn.example/audio.mp3");
    expect(JSON.stringify(cuerpo)).not.toContain("super-secret-key");
  });

  it("responde 503 sin la clave de servicio y no la escribe", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const respuesta = await pedir("gn-02", "token");
    expect(respuesta.status).toBe(503);
    expect(await respuesta.text()).not.toContain("super-secret-key");
  });
});
