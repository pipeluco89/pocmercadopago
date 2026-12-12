import { estadoPublico } from '@/lib/mp';

// Estado de conexión para la interfaz. Nunca incluye el token.
export async function GET() {
  try {
    return Response.json(await estadoPublico());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
