// Pruebas de integración: levanta el Mercado Pago simulado (referencia/mock_mp.js, puerto 4010) y la app
// (`next dev` en el puerto 3101, almacén en memoria). Requiere que no haya otro `next dev` en esta carpeta.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 3101;
const BASE = `http://127.0.0.1:${PUERTO}`;
const SECRETOS = ['APP_USR-fake', 'secreto-de-prueba', 'TG-x'];

let mock, app;
let log = '';
const cuerpos = []; // todo lo que respondió el servidor, para revisar fugas

function matar(p) {
  if (!p || p.exitCode !== null) return;
  if (process.platform === 'win32') {
    try { execFileSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ya terminó */ }
  } else p.kill('SIGKILL');
}

async function get(ruta, init) {
  const r = await fetch(BASE + ruta, { redirect: 'manual', ...init });
  const texto = await r.text();
  cuerpos.push(texto);
  let json = null;
  try { json = JSON.parse(texto); } catch { /* no es JSON */ }
  return { status: r.status, headers: r.headers, texto, json };
}

// Inicia el flujo. `cookie` es lo que el navegador reenviaría al callback.
async function conectar() {
  const r = await get('/api/mp/conectar');
  const loc = new URL(r.headers.get('location'));
  const setCookie = r.headers.get('set-cookie') ?? '';
  return { r, loc, state: loc.searchParams.get('state'), setCookie, cookie: setCookie.split(';')[0] };
}
const conCookie = (cookie) => ({ headers: { cookie } });

before(async () => {
  mock = spawn(process.execPath, [path.join(raiz, 'referencia', 'mock_mp.js')], { stdio: 'ignore' });
  app = spawn(process.execPath, [path.join(raiz, 'node_modules', 'next', 'dist', 'bin', 'next'), 'dev', '-p', String(PUERTO), '-H', '127.0.0.1'], {
    cwd: raiz,
    env: {
      ...process.env,
      MP_ACCESS_TOKEN: '',
      MP_CLIENT_ID: 'cid',
      MP_CLIENT_SECRET: SECRETOS[1],
      MP_REDIRECT_URI: `http://localhost:${PUERTO}/api/mp/callback`,
      MP_API_BASE: 'http://127.0.0.1:4010',
      MP_AUTH_BASE: 'http://127.0.0.1:4010',
      VERCEL_PROJECT_PRODUCTION_URL: 'mi-poc.vercel.test', // como lo expone Vercel: sin https://
      MP_HOSTS_PERMITIDOS: 'localhost,127.0.0.1,[::1],https://Otro.Test:443/',
      SUPABASE_URL: '', // fuerza el almacén en memoria aunque haya un .env.local con Supabase
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  app.stdout.on('data', (d) => (log += d));
  app.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(BASE + '/api/mp/estado')).ok) return; } catch { /* aún no */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('La app no arrancó a tiempo. Log:\n' + log);
}, { timeout: 120000 });

after(() => { matar(app); matar(mock); });

test('sin conectar', async () => {
  const r = await get('/api/mp/estado');
  assert.equal(r.json.conectado, false);
  assert.equal(r.json.oauth, true);
  assert.equal(r.json.almacenamiento, 'memoria');
});

test('generar sin conexión responde 401', async () => {
  assert.equal((await get('/api/mp/generar', { method: 'POST' })).status, 401);
  assert.equal((await get('/api/mp/reporte?tarea=1')).status, 401);
});

test('conectar redirige a autorizar y pone el state en una cookie httpOnly', async () => {
  const { r, loc, state, setCookie, cookie } = await conectar();
  assert.equal(r.status, 302);
  assert.match(state, /^[a-f0-9]{32}$/);
  assert.equal(loc.pathname, '/authorization');
  assert.equal(loc.searchParams.get('client_id'), 'cid');
  assert.equal(loc.searchParams.get('redirect_uri'), `http://localhost:${PUERTO}/api/mp/callback`);
  assert.equal(cookie, `mp_state=${state}`);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(setCookie, /Path=\/api\/mp/);
});

test('state que no coincide con la cookie se rechaza y se borra la cookie', async () => {
  const { cookie } = await conectar();
  const r = await get('/api/mp/callback?code=abc&state=malo', conCookie(cookie));
  assert.equal(r.status, 400);
  assert.match(r.headers.get('set-cookie') ?? '', /Max-Age=0/);
});

test('state correcto pero sin cookie se rechaza (otro navegador)', async () => {
  const { state } = await conectar();
  assert.equal((await get(`/api/mp/callback?code=abc&state=${state}`)).status, 400);
});

test('callback sin code se rechaza', async () => {
  const { state, cookie } = await conectar();
  assert.equal((await get(`/api/mp/callback?state=${state}`, conCookie(cookie))).status, 400);
});

test('callback válido conecta por OAuth y borra la cookie', async () => {
  const { state, cookie } = await conectar();
  const ok = await get(`/api/mp/callback?code=abc&state=${state}`, conCookie(cookie));
  assert.equal(ok.status, 302);
  assert.equal(ok.headers.get('location'), '/');
  assert.match(ok.headers.get('set-cookie') ?? '', /Max-Age=0/);
  const e = (await get('/api/mp/estado')).json;
  assert.deepEqual([e.conectado, e.via, e.userId], [true, 'oauth', 123]);
});

// Inicia el reporte y consulta la tarea hasta que esté listo (el simulado tarda ~3 s).
async function generarCompleto(ruta = '/api/mp/generar') {
  const inicio = await get(ruta, { method: 'POST' });
  assert.equal(inicio.status, 200);
  assert.ok(inicio.json.tarea, 'devuelve el id de la tarea');
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const c = await get('/api/mp/reporte?tarea=' + inicio.json.tarea);
    assert.equal(c.status, 200);
    if (!c.json.pendiente) return { inicio: inicio.json, final: c.json };
  }
  throw new Error('el reporte no estuvo listo a tiempo');
}

test('generar: crea la config si falta, devuelve la tarea sin esperar el archivo', async () => {
  const t0 = Date.now();
  const r = await get('/api/mp/generar?dias=7', { method: 'POST' });
  assert.ok(Date.now() - t0 < 2500, 'no espera la generación del archivo');
  assert.equal(r.status, 200);
  const g = r.json;
  assert.equal(g.pasos[0].status, 404);
  assert.match(g.pasos[0].detalle, /not found/, 'muestra el error crudo de Mercado Pago');
  assert.ok(g.pasos.some((p) => /Crear configuración/.test(p.paso) && p.status === 201));
  assert.equal(g.tarea, '1');
  assert.equal(g.archivo, undefined, 'aún no hay archivo');
});

test('reporte: pendiente mientras se genera y luego trae el archivo parseado', async () => {
  const pendiente = (await get('/api/mp/reporte?tarea=1')).json;
  assert.equal(pendiente.pendiente, true);
  assert.equal(pendiente.estado, 'taken');
  let c;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    c = (await get('/api/mp/reporte?tarea=1')).json;
    if (!c.pendiente) break;
  }
  assert.equal(c.archivo, 'liberaciones-poc-1.csv');
  assert.equal(c.total, 3);
  assert.equal(c.filas[1][3], 'Pago, cuota curso');
  assert.equal(c.filas[2][3], 'Retiro "banco"');
  assert.deepEqual([c.columnaSaldo, c.saldo], ['BALANCE_AMOUNT', '4000']);
});

test('segunda ejecución no recrea la config', async () => {
  const { inicio, final } = await generarCompleto();
  assert.ok(!inicio.pasos.some((p) => /Crear configuración/.test(p.paso)));
  assert.equal(final.archivo, 'liberaciones-poc-2.csv');
});

test('dias fuera de rango se limita a 90 y el rango termina ayer', async () => {
  const g = (await get('/api/mp/generar?dias=500', { method: 'POST' })).json;
  const dia = (ms) => new Date(Date.now() - ms).toISOString().slice(0, 10);
  assert.ok(g.pasos.some((p) => p.paso === `Pedir reporte ${dia(90 * 864e5)} a ${dia(864e5)}`), 'rango de 90 días hasta ayer');
});

test('reporte: id de tarea inválido o ausente responde 400', async () => {
  assert.equal((await get('/api/mp/reporte?tarea=../config')).status, 400);
  assert.equal((await get('/api/mp/reporte')).status, 400);
});

// fetch no deja fijar el encabezado Host; se usa http.request.
const conHost = (host) =>
  new Promise((ok, mal) => {
    const req = http.request({ host: '127.0.0.1', port: PUERTO, path: '/api/mp/estado', headers: { host } }, (res) => {
      res.resume();
      ok(res.statusCode);
    });
    req.on('error', mal);
    req.end();
  });

test('Host no permitido recibe 403', async () => {
  assert.equal(await conHost('evil.test'), 403);
});

test('Host de Vercel (variable del sistema) y de MP_HOSTS_PERMITIDOS se aceptan, aunque vengan con protocolo o puerto', async () => {
  assert.equal(await conHost('mi-poc.vercel.test'), 200);
  assert.equal(await conHost('MI-POC.vercel.test:443'), 200);
  assert.equal(await conHost('otro.test'), 200, 'normaliza https://Otro.Test:443/ de la lista');
});

test('desconectar borra la sesión', async () => {
  assert.equal((await get('/api/mp/desconectar', { method: 'POST' })).status, 200);
  assert.equal((await get('/api/mp/estado')).json.conectado, false);
});

test('ningún token ni secreto aparece en respuestas, página ni logs', async () => {
  const pagina = await get('/');
  assert.equal(pagina.status, 200);
  const todo = cuerpos.join('\n') + '\n' + log;
  for (const s of SECRETOS) assert.ok(!todo.includes(s), `aparece ${s.slice(0, 8)}…`);
});
