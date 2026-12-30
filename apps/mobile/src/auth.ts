import { AUTH_URLS, cargaLocal, esEnlaceAuth, parsearEnlaceAuth, planDeMigracion, type Sesion } from "@audite/domain";
import { CLAVE_MARCADORES, parseMarcadores } from "@audite/domain";
import { STORAGE_KEYS, parseProgress } from "@audite/domain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as AppleAuthentication from "expo-apple-authentication";
import { baseDeContenido } from "./entorno";
import { confirmarRevision, iniciarRevision } from "./revision";

const servidorRevision = () => ({ base: baseDeContenido(), fetch: (url: string, init: RequestInit) => fetch(url, init) });

export function credencialesApp(): { url: string; anon: string } {
  return {
    url: process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "",
    anon: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
  };
}

let cliente: SupabaseClient | null = null;

export function supabaseApp(): SupabaseClient | null {
  const { url, anon } = credencialesApp();
  if (!url || !anon) return null;
  cliente ??= createClient(url, anon, {
    auth: {
      storage: AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
  return cliente;
}

export async function entrarApple(): Promise<Sesion> {
  const remoto = supabaseApp();
  if (!remoto) throw new Error("sin-config");
  const credencial = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
  });
  if (!credencial.identityToken) throw new Error("sin-token");
  const { data, error } = await remoto.auth.signInWithIdToken({ provider: "apple", token: credencial.identityToken });
  if (error || !data.user) throw new Error(error?.message ?? "apple");
  await migrarApp(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? null, proveedor: "apple" };
}

export async function entrarGoogle(idToken: string): Promise<Sesion> {
  const remoto = supabaseApp();
  if (!remoto) throw new Error("sin-config");
  const token = idToken.trim();
  if (!token) throw new Error("sin-token");
  const { data, error } = await remoto.auth.signInWithIdToken({ provider: "google", token });
  if (error || !data.user) throw new Error(error?.message ?? "google");
  await migrarApp(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? null, proveedor: "google" };
}

export async function entrarCorreoApp(email: string): Promise<void> {
  const remoto = supabaseApp();
  if (!remoto) throw new Error("sin-config");
  if (await iniciarRevision(email, servidorRevision())) return;
  const { error } = await remoto.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: AUTH_URLS.callbackApp },
  });
  if (error) throw new Error(error.message);
}

export async function sesionApp(): Promise<Sesion | null> {
  const remoto = supabaseApp();
  if (!remoto) return null;
  const { data } = await remoto.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  return { userId: user.id, email: user.email ?? null, proveedor: "correo" };
}

export async function cerrarApp(): Promise<void> {
  await supabaseApp()?.auth.signOut();
}

export async function borrarApp(): Promise<void> {
  const remoto = supabaseApp();
  const { url, anon } = credencialesApp();
  if (!remoto) throw new Error("sin-config");
  const { data } = await remoto.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("sin-sesion");
  const respuesta = await fetch(`${url}/rest/v1/rpc/delete_my_account`, {
    method: "POST",
    headers: { apikey: anon, Authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  if (!respuesta.ok) throw new Error("borrar");
  await remoto.auth.signOut();
}

async function migrarApp(userId: string): Promise<void> {
  const remoto = supabaseApp();
  if (!remoto) return;
  const clave = `audite.migrado.${userId}`;
  if (await AsyncStorage.getItem(clave)) return;
  const marcadores = parseMarcadores(JSON.parse((await AsyncStorage.getItem(CLAVE_MARCADORES)) || "null"));
  const progreso = parseProgress(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.progress)) || "null"));
  const plan = planDeMigracion(false, cargaLocal(marcadores, progreso));
  if (plan) {
    if (plan.favoritos.length) await remoto.from("favoritos").upsert(plan.favoritos.map((item) => ({ user_id: userId, episode_id: item.episodeId })));
    if (plan.notas.length) await remoto.from("notas").insert(plan.notas.map((item) => ({ user_id: userId, episode_id: item.episodeId, texto: item.texto, versiculo: item.versiculo, segundo: item.segundo })));
    if (plan.progreso.length) await remoto.from("listening_progress").upsert(plan.progreso.map((item) => ({ user_id: userId, episode_id: item.episodeId, position_seconds: item.positionSeconds, completed: item.completed })));
    if (plan.dias.length) await remoto.from("listening_days").upsert(plan.dias.map((day) => ({ user_id: userId, day })));
  }
  await AsyncStorage.setItem(clave, "1");
}


export async function confirmarCodigoApp(email: string, token: string): Promise<Sesion> {
  const remoto = supabaseApp();
  if (!remoto) throw new Error("sin-config");
  const tokenHash = await confirmarRevision(email, token, servidorRevision());
  const { data, error } = await remoto.auth.verifyOtp(
    tokenHash ? { token_hash: tokenHash, type: "magiclink" } : { email: email.trim(), token: token.trim(), type: "email" },
  );
  if (error || !data.user) throw new Error(error?.message ?? "otp");
  await migrarApp(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? null, proveedor: "correo" };
}

/** Intercambia el enlace de acceso (code, token_hash o tokens). No registra el contenido de la URL. */
export async function aplicarEnlaceAuth(url: string): Promise<Sesion | null> {
  const remoto = supabaseApp();
  if (!remoto || !esEnlaceAuth(url)) return null;
  const carga = parsearEnlaceAuth(url);
  if (!carga) return null;
  if (carga.tipo === "code") {
    const { data, error } = await remoto.auth.exchangeCodeForSession(carga.code);
    if (error || !data.user) return null;
    await migrarApp(data.user.id);
    return { userId: data.user.id, email: data.user.email ?? null, proveedor: "correo" };
  }
  if (carga.tipo === "token_hash") {
    const { data, error } = await remoto.auth.verifyOtp({ token_hash: carga.tokenHash, type: carga.otpType });
    if (error || !data.user) return null;
    await migrarApp(data.user.id);
    return { userId: data.user.id, email: data.user.email ?? null, proveedor: "correo" };
  }
  const { data, error } = await remoto.auth.setSession({
    access_token: carga.accessToken,
    refresh_token: carga.refreshToken,
  });
  if (error || !data.user) return null;
  await migrarApp(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? null, proveedor: "correo" };
}

/** Token de acceso de la sesión actual (Supabase lo renueva si hace falta), o null sin sesión. */
export async function tokenAcceso(): Promise<string | null> {
  const remoto = supabaseApp();
  if (!remoto) return null;
  try {
    const { data } = await remoto.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}
