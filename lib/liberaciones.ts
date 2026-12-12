// Flujo del reporte de Liberaciones (docs/02-spec-poc.md). Solo servidor.
import 'server-only';
import { mp, type RespuestaMP } from '@/lib/mp';
import { detectarSaldo, parsearCsv } from '@/lib/csv';

const RUTA = '/v1/account/release_report';
const ESPERA_MS = 2500;
const INTENTOS = 18; // 45 s: cabe en los 60 s de maxDuration (plan gratuito de Vercel)

export interface Paso {
  paso: string;
  status: number;
  detalle: string;
}

export interface ResultadoLiberaciones {
  pasos: Paso[];
  error?: string;
  archivo?: string;
  cabecera?: string[];
  filas?: string[][];
  total?: number;
  saldo?: string | null;
  columnaSaldo?: string | null;
}

const recorte = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 300);

function nombresDeArchivos(r: RespuestaMP): string[] {
  const b = r.body as unknown;
  const lista = Array.isArray(b)
    ? b
    : ((b as { results?: unknown[]; data?: unknown[] } | null)?.results ??
      (b as { data?: unknown[] } | null)?.data ??
      []);
  return (lista as Array<{ file_name?: string; name?: string }>)
    .map((f) => f.file_name || f.name || '')
    .filter(Boolean);
}

const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const dia = (d: Date) => d.toISOString().slice(0, 10);

export async function generarLiberaciones(
  dias: number,
  opciones: { esperaMs?: number; intentos?: number } = {},
): Promise<ResultadoLiberaciones> {
  const esperaMs = opciones.esperaMs ?? ESPERA_MS;
  const intentos = opciones.intentos ?? INTENTOS;
  const pasos: Paso[] = [];
  // `ver`: mostrar el cuerpo también si fue exitoso (útil para documentar hallazgos).
  const paso = (nombre: string, r: RespuestaMP, ver = false) =>
    pasos.push({ paso: nombre, status: r.status, detalle: r.status >= 400 || ver ? recorte(r.body) : 'ok' });

  // 1. Config: solo se crea si falta.
  let r = await mp('GET', RUTA + '/config');
  paso('Leer configuración del reporte', r);
  if (r.status === 401 || r.status === 403) {
    return { pasos, error: `Mercado Pago rechazó el token (${r.status}).` };
  }
  if (r.status === 404 || (r.status >= 400 && r.status < 500)) {
    // Verificado contra la API real (docs/06-hallazgos.md): sin include_withdrawal_at_end, execute_after_withdrawal
    // y frequency responde 400. BALANCE_AMOUNT debe pedirse como columna o el CSV no trae saldo.
    r = await mp('POST', RUTA + '/config', {
      file_name_prefix: 'liberaciones-poc',
      include_withdrawal_at_end: true,
      execute_after_withdrawal: false,
      display_timezone: 'GMT-04',
      frequency: { hour: 0, type: 'monthly', value: 1 },
      columns: [
        'DATE',
        'SOURCE_ID',
        'EXTERNAL_REFERENCE',
        'RECORD_TYPE',
        'DESCRIPTION',
        'NET_CREDIT_AMOUNT',
        'NET_DEBIT_AMOUNT',
        'BALANCE_AMOUNT',
      ].map((key) => ({ key })),
    });
    paso('Crear configuración (una sola vez por cuenta)', r);
    if (r.status === 401 || r.status === 403) {
      return { pasos, error: `Mercado Pago rechazó el token (${r.status}).` };
    }
    if (r.status >= 400) return { pasos, error: 'No se pudo crear la configuración del reporte.' };
  } else if (r.status >= 500) {
    return { pasos, error: 'Mercado Pago respondió con error al leer la configuración.' };
  }

  // 2. Archivos existentes.
  const antes = new Set(nombresDeArchivos(await mp('GET', RUTA + '/list')));

  // 3. Crear reporte.
  // Mercado Pago exige que la fecha final sea anterior a hoy (max_date_end_exceeded): el rango termina ayer.
  const fin = new Date(Date.now() - 864e5);
  const ini = new Date(Date.now() - dias * 864e5);
  r = await mp('POST', RUTA, { begin_date: dia(ini) + 'T00:00:00Z', end_date: dia(fin) + 'T23:59:59Z' });
  paso(`Pedir reporte ${dia(ini)} a ${dia(fin)}`, r, true);
  if (r.status >= 400) return { pasos, error: 'No se pudo pedir el reporte.' };

  // 4. Esperar archivo nuevo.
  let archivo: string | null = null;
  for (let i = 0; i < intentos && !archivo; i++) {
    await dormir(esperaMs);
    const l = await mp('GET', RUTA + '/list');
    archivo = nombresDeArchivos(l).find((n) => !antes.has(n)) ?? null;
  }
  pasos.push({
    paso: 'Esperar archivo nuevo',
    status: archivo ? 200 : 408,
    detalle: archivo ?? `No apareció en ${Math.round((esperaMs * intentos) / 1000)} s. Reintenta: puede tardar más.`,
  });
  if (!archivo) return { pasos, error: 'El reporte aún no está listo.' };

  // 5. Descargar y parsear.
  r = await mp('GET', RUTA + '/' + encodeURIComponent(archivo));
  paso('Descargar ' + archivo, r);
  if (r.status >= 400) return { pasos, error: 'No se pudo descargar el reporte.' };

  const [cabecera, ...datos] = parsearCsv(r.texto);
  if (!cabecera) return { pasos, archivo, error: 'El archivo está vacío.' };
  const { saldo, columnaSaldo } = detectarSaldo(cabecera, datos);
  return { pasos, archivo, cabecera, filas: datos.slice(0, 100), total: datos.length, saldo, columnaSaldo };
}
