import { API_BASE, guardarToken, redirectUri, sesion } from '@/lib/mp';

// Retorno de Mercado Pago: valida `state`, canjea `code` por token y vuelve a `/`.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const s = sesion();
  const esperado = s.estado;
  s.estado = null; // un solo uso, también si falla

  const code = p.get('code');
  if (!code || !esperado || p.get('state') !== esperado) {
    return Response.json({ error: 'state inválido o falta code' }, { status: 400 });
  }

  const r = await fetch(API_BASE() + '/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_id: process.env.MP_CLIENT_ID,
      client_secret: process.env.MP_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(),
    }),
    cache: 'no-store',
  });
  const b = (await r.json().catch(() => ({}))) as {
    access_token?: string;
    user_id?: string | number;
    message?: string;
    error?: string;
  };
  if (!r.ok || !b.access_token) {
    // Solo estado y mensaje de error; nunca el cuerpo completo ni el token.
    return Response.json(
      { error: 'No se obtuvo el token', status: r.status, detalle: b.message || b.error },
      { status: 400 },
    );
  }
  guardarToken(b.access_token, 'oauth', b.user_id ?? null);
  return new Response(null, { status: 302, headers: { location: '/' } });
}
