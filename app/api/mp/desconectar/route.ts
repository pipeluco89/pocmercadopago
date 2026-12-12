import { borrarToken } from '@/lib/mp';

export async function POST() {
  borrarToken();
  return Response.json({ ok: true });
}
