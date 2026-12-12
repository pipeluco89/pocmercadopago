import { borrarConexion } from '@/lib/mp';

export async function POST() {
  try {
    await borrarConexion();
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
