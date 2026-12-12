import { randomBytes } from 'node:crypto';
import { AUTH_BASE, redirectUri, sesion } from '@/lib/mp';

// Inicia el OAuth: genera un `state` de un solo uso y redirige a Mercado Pago.
export async function GET() {
  const clientId = process.env.MP_CLIENT_ID;
  if (!clientId || !process.env.MP_CLIENT_SECRET) {
    return Response.json({ error: 'Falta MP_CLIENT_ID y MP_CLIENT_SECRET en .env.local' }, { status: 400 });
  }
  const estado = randomBytes(16).toString('hex');
  sesion().estado = estado;

  const u = new URL(AUTH_BASE() + '/authorization');
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('platform_id', 'mp');
  u.searchParams.set('state', estado);
  u.searchParams.set('redirect_uri', redirectUri());
  return new Response(null, { status: 302, headers: { location: u.toString() } });
}
