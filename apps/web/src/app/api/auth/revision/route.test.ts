import { beforeEach, describe, expect, it, vi } from "vitest";

const doble = vi.hoisted(() => ({ rpc: vi.fn(), generateLink: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: doble.rpc, auth: { admin: { generateLink: doble.generateLink } } }) }));

import { POST } from "./route";

const CORREO = "revision@audite.test";
async function pedir(cuerpo: unknown) {
  const r = await POST(new Request("http://audite.test/api/auth/revision", { method: "POST", body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));
  return { estado: r.status, cuerpo: await r.json() };
}

describe("POST /api/auth/revision", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(process.env, { APPLE_REVIEW_EMAIL: CORREO, APPLE_REVIEW_CODE: "482915", NEXT_PUBLIC_SUPABASE_URL: "https://ejemplo.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "s" });
    doble.rpc.mockResolvedValue({ data: true, error: null });
    doble.generateLink.mockResolvedValue({ data: { properties: { hashed_token: "hash" } }, error: null });
  });

  it("sin las dos variables, o con un código que no es de 6 cifras, no existe", async () => {
    for (const cambio of [{ APPLE_REVIEW_EMAIL: "" }, { APPLE_REVIEW_CODE: "" }, { APPLE_REVIEW_CODE: "123" }]) {
      Object.assign(process.env, { APPLE_REVIEW_EMAIL: CORREO, APPLE_REVIEW_CODE: "482915", ...cambio });
      expect((await pedir({ email: CORREO, paso: "iniciar" })).estado).toBe(404);
      expect((await pedir({ email: CORREO, codigo: "482915" })).estado).toBe(404);
    }
    delete process.env.APPLE_REVIEW_EMAIL;
    expect((await pedir({ email: "", codigo: "482915" })).estado).toBe(404);
  });

  it("otro correo: 404, aunque acierte el código", async () => {
    expect((await pedir({ email: "otra@audite.test", paso: "iniciar" })).estado).toBe(404);
    expect((await pedir({ email: "otra@audite.test", codigo: "482915" })).estado).toBe(404);
    for (const raro of ["{", "null", {}, { email: 5 }]) expect((await pedir(raro)).estado).toBe(404);
    expect(doble.rpc).not.toHaveBeenCalled();
    expect(doble.generateLink).not.toHaveBeenCalled();
  });

  it("iniciar no envía nada", async () => {
    expect(await pedir({ email: ` ${CORREO.toUpperCase()} `, paso: "iniciar" })).toEqual({ estado: 200, cuerpo: { ok: true, revision: true } });
    expect(doble.generateLink).not.toHaveBeenCalled();
  });

  it("código incorrecto: 401; correcto: el token", async () => {
    for (const codigo of ["000000", "48291", "", 482915, undefined]) expect((await pedir({ email: CORREO, codigo })).estado).toBe(401);
    expect(doble.generateLink).not.toHaveBeenCalled();
    expect(await pedir({ email: CORREO, codigo: "482915" })).toEqual({ estado: 200, cuerpo: { tokenHash: "hash" } });
    expect(doble.generateLink).toHaveBeenCalledExactlyOnceWith({ type: "magiclink", email: CORREO });
  });

  it("agotados los intentos, o si no se pueden contar, no entra ni con el código bueno", async () => {
    doble.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect((await pedir({ email: CORREO, codigo: "482915" })).estado).toBe(429);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    doble.rpc.mockResolvedValueOnce({ data: null, error: { message: "no existe" } });
    expect((await pedir({ email: CORREO, codigo: "482915" })).estado).toBe(503);
    expect(doble.generateLink).not.toHaveBeenCalled();
  });
});
