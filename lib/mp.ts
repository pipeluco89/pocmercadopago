// Cliente de Mercado Pago. Solo servidor: importar únicamente desde rutas de API.
// El token vive en memoria (singleton) y nunca sale de este módulo hacia respuestas ni logs.
import 'server-only';

export type ViaConexion = 'oauth' | 'token';

export interface SesionMP {
  token: string | null;
  via: ViaConexion | null;
  userId: string | number | null;
  /** `state` del intento de OAuth en curso (un solo uso). */
  estado: string | null;
}

export interface RespuestaMP {
  status: number;
  /** Cuerpo parseado como JSON si fue posible; si no, el texto crudo. */
  body: unknown;
  /** Cuerpo crudo tal como llegó (necesario para descargar CSV). */
  texto: string;
}

export const API_BASE = () => process.env.MP_API_BASE || 'https://api.mercadopago.com';
export const AUTH_BASE = () => process.env.MP_AUTH_BASE || 'https://auth.mercadopago.com';

// globalThis para que sobreviva a la recarga en caliente de `next dev`.
const g = globalThis as unknown as { __mpSesion?: SesionMP };

function nueva(): SesionMP {
  const t = process.env.MP_ACCESS_TOKEN || null;
  return { token: t, via: t ? 'token' : null, userId: null, estado: null };
}

export function sesion(): SesionMP {
  return (g.__mpSesion ??= nueva());
}

export function guardarToken(token: string, via: ViaConexion, userId: string | number | null = null) {
  Object.assign(sesion(), { token, via, userId });
}

export function borrarToken() {
  Object.assign(sesion(), { token: null, via: null, userId: null, estado: null });
}

/** Estado seguro para exponer al navegador: sin token. */
export function estadoPublico() {
  const s = sesion();
  return {
    conectado: !!s.token,
    via: s.via,
    userId: s.userId,
    oauth: !!(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET),
  };
}

/**
 * Llama a la API de Mercado Pago con el token de la sesión.
 * No lanza por 4xx/5xx: devuelve estado y cuerpo crudo para el panel de depuración.
 * Nunca incluye el encabezado Authorization en lo que devuelve.
 */
export async function mp(metodo: string, ruta: string, cuerpo?: unknown): Promise<RespuestaMP> {
  const { token } = sesion();
  if (!token) return { status: 401, body: { error: 'Sin conexión: falta token.' }, texto: '' };
  const r = await fetch(API_BASE() + ruta, {
    method: metodo,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      Authorization: 'Bearer ' + token,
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

/** Debe coincidir exactamente con la URL registrada en la aplicación. */
export const redirectUri = () =>
  process.env.MP_REDIRECT_URI || 'http://localhost:3000/api/mp/callback';
