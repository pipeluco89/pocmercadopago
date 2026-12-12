// El `state` del OAuth viaja en una cookie httpOnly (en serverless no hay memoria compartida entre invocaciones).
// La cookie solo la ve el navegador que inició el flujo y solo se envía a /api/mp/*.
import { redirectUri } from '@/lib/mp';

const NOMBRE = 'mp_state';

function atributos(maxAge: number) {
  const segura = redirectUri().startsWith('https:') ? '; Secure' : '';
  return `Path=/api/mp; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${segura}`;
}

export const cookieEstado = (estado: string) => `${NOMBRE}=${estado}; ${atributos(600)}`;
export const borrarCookieEstado = () => `${NOMBRE}=; ${atributos(0)}`;

export function leerCookieEstado(req: Request): string | null {
  const m = (req.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${NOMBRE}=([a-f0-9]+)`));
  return m ? m[1] : null;
}
