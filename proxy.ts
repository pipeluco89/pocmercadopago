import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Defensa contra DNS rebinding (docs/04-seguridad.md): solo se atiende si el Host es uno esperado.
// En un despliegue (Vercel) se define MP_HOSTS_PERMITIDOS con el dominio, p. ej. "mi-app.vercel.app".
const permitidos = () =>
  (process.env.MP_HOSTS_PERMITIDOS || 'localhost,127.0.0.1,[::1]')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export function proxy(req: NextRequest) {
  const host = (req.headers.get('host') ?? '').toLowerCase().replace(/:\d+$/, '');
  if (!permitidos().includes(host)) {
    return new NextResponse('Host no permitido', { status: 403 });
  }
  return NextResponse.next();
}
