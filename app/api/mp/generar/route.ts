import { generarLiberaciones } from '@/lib/liberaciones';
import { leerConexion } from '@/lib/mp';

// Segundos máximos de la función en Vercel (plan gratuito: 60). La espera del archivo se ajusta a este límite.
export const maxDuration = 60;

// Genera y trae el reporte de Liberaciones de los últimos N días (1 a 90, por defecto 30).
export async function POST(req: Request) {
  try {
    if (!(await leerConexion())) {
      return Response.json({ error: 'Conecta primero la cuenta.' }, { status: 401 });
    }
    const n = Number(new URL(req.url).searchParams.get('dias'));
    const dias = Math.min(Math.max(Number.isFinite(n) && n > 0 ? Math.floor(n) : 30, 1), 90);
    return Response.json(await generarLiberaciones(dias));
  } catch (e) {
    return Response.json({ error: 'Error inesperado: ' + (e instanceof Error ? e.message : String(e)) }, { status: 500 });
  }
}
