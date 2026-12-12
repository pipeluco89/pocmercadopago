// Flujo del reporte de Liberaciones (docs/02-spec-poc.md). Solo servidor.
import 'server-only';
import { mp, type RespuestaMP } from '@/lib/mp';
import { detectarSaldo, parsearCsv } from '@/lib/csv';

const RUTA = '/v1/account/release_report';

export interface Paso {
  paso: string;
  status: number;
  detalle: string;
}

export interface ResultadoLiberaciones {
  pasos: Paso[];
  error?: string;
  /** Id de la tarea de Mercado Pago, devuelto al iniciar. */
  tarea?: string;
  /** Al consultar: el archivo aún no está listo. */
  pendiente?: boolean;
  /** Estado de la tarea según Mercado Pago (taken, data-pending, processed…). */
  estado?: string;
  archivo?: string;
  cabecera?: string[];
  filas?: string[][];
  total?: number;
  saldo?: string | null;
  columnaSaldo?: string | null;
}

const recorte = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 300);

const dia = (d: Date) => d.toISOString().slice(0, 10);

const mensajeToken = (status: number) => `Mercado Pago rechazó el token (${status}).`;

/**
 * Paso 1: crea la configuración si falta y pide el reporte. NO espera el archivo: la generación puede tardar
 * de segundos a minutos (verificado: 2 s con 8 días, ~60 s con 30), más que el límite de una función en Vercel.
 * El cliente consulta después con `consultarLiberaciones(tarea)`.
 */
export async function iniciarLiberaciones(dias: number): Promise<ResultadoLiberaciones> {
  const pasos: Paso[] = [];
  // `ver`: mostrar el cuerpo también si fue exitoso (útil para documentar hallazgos).
  const paso = (nombre: string, r: RespuestaMP, ver = false) =>
    pasos.push({ paso: nombre, status: r.status, detalle: r.status >= 400 || ver ? recorte(r.body) : 'ok' });

  // 1. Config: solo se crea si falta.
  let r = await mp('GET', RUTA + '/config');
  paso('Leer configuración del reporte', r);
  if (r.status === 401 || r.status === 403) return { pasos, error: mensajeToken(r.status) };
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
    if (r.status === 401 || r.status === 403) return { pasos, error: mensajeToken(r.status) };
    if (r.status >= 400) return { pasos, error: 'No se pudo crear la configuración del reporte.' };
  } else if (r.status >= 500) {
    return { pasos, error: 'Mercado Pago respondió con error al leer la configuración.' };
  }

  // 2. Crear reporte. Mercado Pago exige que la fecha final sea anterior a hoy (max_date_end_exceeded): termina ayer.
  const fin = new Date(Date.now() - 864e5);
  const ini = new Date(Date.now() - dias * 864e5);
  r = await mp('POST', RUTA, { begin_date: dia(ini) + 'T00:00:00Z', end_date: dia(fin) + 'T23:59:59Z' });
  paso(`Pedir reporte ${dia(ini)} a ${dia(fin)}`, r, true);
  if (r.status >= 400) return { pasos, error: 'No se pudo pedir el reporte.' };
  const id = (r.body as { id?: string | number } | null)?.id;
  if (id === undefined || id === null) return { pasos, error: 'Mercado Pago no devolvió el id de la tarea.' };
  return { pasos, tarea: String(id) };
}

/**
 * Paso 2: consulta la tarea. Si ya está `processed`, busca el archivo por `report_id`, lo descarga y lo parsea.
 * Si no, responde `pendiente` con el estado de Mercado Pago.
 */
export async function consultarLiberaciones(tarea: string): Promise<ResultadoLiberaciones> {
  const pasos: Paso[] = [];
  const t = await mp('GET', `${RUTA}/task/${encodeURIComponent(tarea)}`);
  if (t.status === 401 || t.status === 403) return { pasos, error: mensajeToken(t.status) };
  if (t.status >= 400) {
    pasos.push({ paso: 'Consultar tarea ' + tarea, status: t.status, detalle: recorte(t.body) });
    return { pasos, error: 'No se pudo consultar la tarea del reporte.' };
  }
  const { status: estado, report_id: reporteId } = (t.body ?? {}) as { status?: string; report_id?: string | number };
  if (estado && /error|fail/i.test(estado)) {
    pasos.push({ paso: 'Consultar tarea ' + tarea, status: t.status, detalle: recorte(t.body) });
    return { pasos, estado, error: `Mercado Pago no pudo generar el reporte (estado: ${estado}).` };
  }
  if (estado !== 'processed' || reporteId === undefined || reporteId === null) {
    return { pasos, pendiente: true, estado: estado ?? 'desconocido' };
  }

  // El archivo aparece en la lista con id = report_id de la tarea.
  const l = await mp('GET', RUTA + '/list');
  if (l.status >= 400) {
    pasos.push({ paso: 'Listar reportes', status: l.status, detalle: recorte(l.body) });
    return { pasos, error: 'No se pudo listar los reportes.' };
  }
  const lista = (Array.isArray(l.body) ? l.body : []) as Array<{ id?: string | number; file_name?: string }>;
  const archivo = lista.find((f) => String(f.id) === String(reporteId))?.file_name;
  if (!archivo) return { pasos, pendiente: true, estado: 'processed (archivo aún sin listar)' };

  const r = await mp('GET', RUTA + '/' + encodeURIComponent(archivo));
  pasos.push({ paso: 'Descargar ' + archivo, status: r.status, detalle: r.status >= 400 ? recorte(r.body) : 'ok' });
  if (r.status >= 400) return { pasos, error: 'No se pudo descargar el reporte.' };

  const [cabecera, ...datos] = parsearCsv(r.texto);
  if (!cabecera) return { pasos, archivo, error: 'El archivo está vacío.' };
  const { saldo, columnaSaldo } = detectarSaldo(cabecera, datos);
  return { pasos, archivo, estado, cabecera, filas: datos.slice(0, 100), total: datos.length, saldo, columnaSaldo };
}
