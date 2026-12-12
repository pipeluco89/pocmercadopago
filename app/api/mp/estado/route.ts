import { estadoPublico } from '@/lib/mp';

// Estado de conexión para la interfaz. Nunca incluye el token.
export async function GET() {
  return Response.json(estadoPublico());
}
