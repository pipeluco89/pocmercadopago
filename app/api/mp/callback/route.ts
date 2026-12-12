import { API_BASE, guardarConexion, redirectUri } from '@/lib/mp';
import { borrarCookieEstado, leerCookieEstado } from '@/lib/estado-oauth';

// Retorno de Mercado Pago: valida `state` (cookie), canjea `code` por token y vuelve a `/`.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const esperado = leerCookieEstado(req);
  const limpiar = { 'set-cookie': borrarCookieEstado() }; // un solo uso, también si falla

  const code = p.get('code');
  if (!code || !esperado || p.get('state') !== esperado) {
    return Response.json({ error: 'state inválido o falta code' }, { status: 400, headers: limpiar });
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
    refresh_token?: string;
    expires_in?: number;
    user_id?: string | number;
    message?: string;
    error?: string;
  };
  if (!r.ok || !b.access_token) {
    // Solo estado y mensaje de error; nunca el cuerpo completo ni el token.
    return Response.json(
      { error: 'No se obtuvo el token', status: r.status, detalle: b.message || b.error },
      { status: 400, headers: limpiar },
    );
  }
  try {
    await guardarConexion({
      token: b.access_token,
      via: 'oauth',
      userId: b.user_id ?? null,
      refreshToken: b.refresh_token ?? null,
      expiraAt: b.expires_in ? new Date(Date.now() + b.expires_in * 1000).toISOString() : null,
    });
  } catch (e) {
    return Response.json(
      { error: 'No se pudo guardar la conexión: ' + (e instanceof Error ? e.message : String(e)) },
      { status: 500, headers: limpiar },
    );
  }
  return new Response(null, { status: 302, headers: { location: '/', ...limpiar } });
}
