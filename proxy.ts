import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Defensa contra DNS rebinding (docs/04-seguridad.md): solo se atiende si el Host es uno esperado.
// Hosts permitidos = MP_HOSTS_PERMITIDOS (lista separada por comas; por defecto, localhost)
//   + los dominios que Vercel expone solos como variables del sistema (producción, rama y despliegue).
// Se normalizan: sin protocolo, sin ruta, sin puerto y en minúsculas.
const normalizar = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');

function permitidos(): Set<string> {
  const lista = (process.env.MP_HOSTS_PERMITIDOS || 'localhost,127.0.0.1,[::1]').split(',');
  const vercel = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL];
  return new Set([...lista, ...vercel].filter((h): h is string => !!h).map(normalizar).filter(Boolean));
}

export function proxy(req: NextRequest) {
  const host = normalizar(req.headers.get('host') ?? '');
  if (!permitidos().has(host)) {
    // Dice cuál host se rechazó (no es secreto: lo envía el cliente) para poder corregir la configuración.
    return new NextResponse(
      `Host no permitido: «${host}». Agrégalo a MP_HOSTS_PERMITIDOS (ver docs/07-despliegue.md).`,
      { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  }
  return NextResponse.next();
}
