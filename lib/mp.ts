// Cliente de Mercado Pago. Solo servidor: importar únicamente desde rutas de API.
// El token vive en el almacén (Supabase cifrado, o memoria en local) y nunca sale hacia respuestas ni logs.
import 'server-only';
import { almacen, almacenamiento, type Conexion } from '@/lib/almacen';

export type { Conexion, ViaConexion } from '@/lib/almacen';

export interface RespuestaMP {
  status: number;
  /** Cuerpo parseado como JSON si fue posible; si no, el texto crudo. */
  body: unknown;
  /** Cuerpo crudo tal como llegó (necesario para descargar CSV). */
  texto: string;
}

export const API_BASE = () => process.env.MP_API_BASE || 'https://api.mercadopago.com';
export const AUTH_BASE = () => process.env.MP_AUTH_BASE || 'https://auth.mercadopago.com';

/** Debe coincidir exactamente con la URL registrada en la aplicación. */
export const redirectUri = () => process.env.MP_REDIRECT_URI || 'http://localhost:3000/api/mp/callback';

/** Conexión guardada; si no hay, el token de MP_ACCESS_TOKEN (opción rápida por entorno). */
export async function leerConexion(): Promise<Conexion | null> {
  const guardada = await almacen().leer();
  if (guardada) return guardada;
  const t = process.env.MP_ACCESS_TOKEN;
  return t ? { token: t, via: 'token', userId: null } : null;
}

export const guardarConexion = (c: Conexion) => almacen().guardar(c);
export const borrarConexion = () => almacen().borrar();

/** Estado seguro para exponer al navegador: sin token. */
export async function estadoPublico() {
  const c = await leerConexion();
  return {
    conectado: !!c,
    via: c?.via ?? null,
    userId: c?.userId ?? null,
    oauth: !!(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET),
    almacenamiento: almacenamiento(),
  };
}

/**
 * Llama a la API de Mercado Pago con el token guardado.
 * No lanza por 4xx/5xx: devuelve estado y cuerpo crudo para el panel de depuración.
 * Nunca incluye el encabezado Authorization en lo que devuelve.
 */
export async function mp(metodo: string, ruta: string, cuerpo?: unknown): Promise<RespuestaMP> {
  const c = await leerConexion();
  if (!c) return { status: 401, body: { error: 'Sin conexión: falta token.' }, texto: '' };
  const r = await fetch(API_BASE() + ruta, {
    method: metodo,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      Authorization: 'Bearer ' + c.token,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    cache: 'no-store',
  });
  const texto = await r.text();
  let body: unknown = texto;
  try {
    body = JSON.parse(texto);
  } catch {
    /* no es JSON (p. ej. CSV): se deja el texto */
  }
  return { status: r.status, body, texto };
}
