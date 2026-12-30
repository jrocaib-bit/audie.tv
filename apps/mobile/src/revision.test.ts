import { beforeEach, describe, expect, it, vi } from "vitest";

const remoto = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: remoto }) }));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: async () => "1", setItem: async () => undefined } }));
vi.mock("expo-apple-authentication", () => ({}));

import { confirmarCodigoApp, entrarCorreoApp } from "./auth";

const servidor = vi.fn();
const responde = (status: number, cuerpo: unknown = {}) => ({ status, json: async () => cuerpo });

describe("entrar con código", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", servidor);
    process.env.EXPO_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "anon";
    remoto.signInWithOtp.mockResolvedValue({ error: null });
    remoto.verifyOtp.mockResolvedValue({ data: { user: { id: "u", email: "x" } }, error: null });
  });

  it("cualquier persona: correo y código de Supabase, y el código no se envía a la revisión", async () => {
    servidor.mockResolvedValue(responde(404));
    await entrarCorreoApp(" ana@audite.test ");
    expect(remoto.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ email: "ana@audite.test" }));
    await confirmarCodigoApp("ana@audite.test", "123456");
    expect(remoto.verifyOtp).toHaveBeenCalledExactlyOnceWith({ email: "ana@audite.test", token: "123456", type: "email" });
    expect(servidor).toHaveBeenCalledOnce();
  });

  it("si la comprobación falla o el servidor da error, se entra igual", async () => {
    servidor.mockRejectedValueOnce(new Error("sin red"));
    await entrarCorreoApp("ana@audite.test");
    servidor.mockResolvedValueOnce(responde(500));
    await entrarCorreoApp("ana@audite.test");
    expect(remoto.signInWithOtp).toHaveBeenCalledTimes(2);
  });

  it("la cuenta de revisión: sin correo, y entra con el token del servidor", async () => {
    servidor.mockResolvedValueOnce(responde(200, { ok: true, revision: true })).mockResolvedValueOnce(responde(200, { tokenHash: "hash" }));
    await entrarCorreoApp("Revision@audite.test");
    expect(remoto.signInWithOtp).not.toHaveBeenCalled();
    await confirmarCodigoApp("revision@audite.test", "654321");
    expect(remoto.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: "hash", type: "magiclink" });
  });

  it("la cuenta de revisión con un código incorrecto no entra", async () => {
    servidor.mockResolvedValueOnce(responde(200, { ok: true, revision: true })).mockResolvedValueOnce(responde(401));
    remoto.verifyOtp.mockResolvedValue({ data: { user: null }, error: { message: "otp" } });
    await entrarCorreoApp("revision@audite.test");
    await expect(confirmarCodigoApp("revision@audite.test", "000000")).rejects.toThrow("otp");
  });
});
