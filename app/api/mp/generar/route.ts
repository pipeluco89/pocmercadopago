import { generarLiberaciones } from '@/lib/liberaciones';
import { sesion } from '@/lib/mp';

// Genera y trae el reporte de Liberaciones de los últimos N días (1 a 90, por defecto 30).
export async function POST(req: Request) {
  if (!sesion().token) {
    return Response.json({ error: 'Conecta primero la cuenta.' }, { status: 401 });
  }
  const n = Number(new URL(req.url).searchParams.get('dias'));
  const dias = Math.min(Math.max(Number.isFinite(n) && n > 0 ? Math.floor(n) : 30, 1), 90);
  try {
    return Response.json(await generarLiberaciones(dias));
  } catch (e) {
    return Response.json({ error: 'Error inesperado: ' + (e instanceof Error ? e.message : String(e)) }, { status: 500 });
  }
}
