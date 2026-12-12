import { iniciarLiberaciones } from '@/lib/liberaciones';
import { leerConexion } from '@/lib/mp';

export const maxDuration = 60;

// Inicia el reporte de Liberaciones de los últimos N días (1 a 90, por defecto 30) y devuelve el id de la tarea.
// No espera el archivo: el cliente consulta GET /api/mp/reporte?tarea=ID.
export async function POST(req: Request) {
  try {
    if (!(await leerConexion())) {
      return Response.json({ error: 'Conecta primero la cuenta.' }, { status: 401 });
    }
    const n = Number(new URL(req.url).searchParams.get('dias'));
    const dias = Math.min(Math.max(Number.isFinite(n) && n > 0 ? Math.floor(n) : 30, 1), 90);
    return Response.json(await iniciarLiberaciones(dias));
  } catch (e) {
    return Response.json({ error: 'Error inesperado: ' + (e instanceof Error ? e.message : String(e)) }, { status: 500 });
  }
}
