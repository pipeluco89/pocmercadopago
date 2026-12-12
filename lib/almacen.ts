// Dónde vive la conexión con Mercado Pago. Solo servidor.
// - Supabase (si hay SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY): persistente y cifrado. Para Vercel.
// - Memoria: para desarrollo local y pruebas. Se pierde al reiniciar y NO sirve en serverless.
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { cifrar, descifrar } from '@/lib/cripto';

export type ViaConexion = 'oauth' | 'token';

export interface Conexion {
  token: string;
  via: ViaConexion;
  userId: string | number | null;
  refreshToken?: string | null;
  /** ISO 8601; cuándo vence el access token, si Mercado Pago lo informó. */
  expiraAt?: string | null;
}

export interface Almacen {
  leer(): Promise<Conexion | null>;
  guardar(c: Conexion): Promise<void>;
  borrar(): Promise<void>;
}

const CLAVE = 'poc';

function enMemoria(): Almacen {
  // globalThis para sobrevivir a la recarga en caliente de `next dev`.
  const g = globalThis as unknown as { __mpConexion?: Conexion | null };
  return {
    async leer() {
      return g.__mpConexion ?? null;
    },
    async guardar(c) {
      g.__mpConexion = c;
    },
    async borrar() {
      g.__mpConexion = null;
    },
  };
}

function enSupabase(url: string, claveServicio: string): Almacen {
  const db = createClient(url, claveServicio, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    async leer() {
      const { data, error } = await db.from('mp_conexion').select('*').eq('clave', CLAVE).maybeSingle();
      if (error) throw new Error('Supabase: ' + error.message);
      if (!data) return null;
      return {
        token: descifrar(data.token_cifrado),
        via: data.via,
        userId: data.user_id,
        refreshToken: data.refresh_cifrado ? descifrar(data.refresh_cifrado) : null,
        expiraAt: data.expira_at,
      };
    },
    async guardar(c) {
      const { error } = await db.from('mp_conexion').upsert({
        clave: CLAVE,
        via: c.via,
        user_id: c.userId === null ? null : String(c.userId),
        token_cifrado: cifrar(c.token),
        refresh_cifrado: c.refreshToken ? cifrar(c.refreshToken) : null,
        expira_at: c.expiraAt ?? null,
        actualizado_at: new Date().toISOString(),
      });
      if (error) throw new Error('Supabase: ' + error.message);
    },
    async borrar() {
      const { error } = await db.from('mp_conexion').delete().eq('clave', CLAVE);
      if (error) throw new Error('Supabase: ' + error.message);
    },
  };
}

const g = globalThis as unknown as { __mpAlmacen?: Almacen };

export function almacen(): Almacen {
  if (!g.__mpAlmacen) {
    const url = process.env.SUPABASE_URL;
    const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    g.__mpAlmacen = url && clave ? enSupabase(url, clave) : enMemoria();
  }
  return g.__mpAlmacen;
}

export const almacenamiento = () => (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'supabase' : 'memoria');
