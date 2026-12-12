import { consultarLiberaciones } from '@/lib/liberaciones';
import { leerConexion } from '@/lib/mp';

export const maxDuration = 60;

// Consulta una tarea de reporte: { pendiente, estado } mientras se genera; con el archivo listo, lo trae y lo parsea.
export async function GET(req: Request) {
  try {
    if (!(await leerConexion())) {
      return Response.json({ error: 'Conecta primero la cuenta.' }, { status: 401 });
    }
    const tarea = new URL(req.url).searchParams.get('tarea') ?? '';
    if (!/^\d{1,20}$/.test(tarea)) {
      return Response.json({ error: 'Falta el id de la tarea (solo dígitos).' }, { status: 400 });
    }
    return Response.json(await consultarLiberaciones(tarea));
  } catch (e) {
    return Response.json({ error: 'Error inesperado: ' + (e instanceof Error ? e.message : String(e)) }, { status: 500 });
  }
}
