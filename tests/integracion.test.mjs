// Pruebas de integración: levanta el Mercado Pago simulado (referencia/mock_mp.js, puerto 4010) y la app
// (`next dev` en el puerto 3101). Requiere que no haya otro `next dev` corriendo en esta carpeta.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 3101;
const BASE = `http://127.0.0.1:${PUERTO}`;
const SECRETOS = ['APP_USR-fake', 'secreto-de-prueba'];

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

let state;

test('sin conectar', async () => {
  const r = await get('/api/mp/estado');
  assert.equal(r.json.conectado, false);
  assert.equal(r.json.oauth, true);
});

test('generar sin conexión responde 401', async () => {
  assert.equal((await get('/api/mp/generar', { method: 'POST' })).status, 401);
});

test('conectar redirige a autorizar con state, client_id y redirect_uri', async () => {
  const r = await get('/api/mp/conectar');
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get('location'));
  state = loc.searchParams.get('state');
  assert.match(state, /^[a-f0-9]{32}$/);
  assert.equal(loc.pathname, '/authorization');
  assert.equal(loc.searchParams.get('client_id'), 'cid');
  assert.equal(loc.searchParams.get('redirect_uri'), `http://localhost:${PUERTO}/api/mp/callback`);
});

test('state incorrecto se rechaza (y invalida el intento)', async () => {
  assert.equal((await get('/api/mp/callback?code=abc&state=malo')).status, 400);
  assert.equal((await get(`/api/mp/callback?code=abc&state=${state}`)).status, 400, 'el state bueno ya no sirve tras un fallo');
});

test('callback sin code se rechaza', async () => {
  const loc = new URL((await get('/api/mp/conectar')).headers.get('location'));
  assert.equal((await get(`/api/mp/callback?state=${loc.searchParams.get('state')}`)).status, 400);
});

test('callback válido conecta por OAuth y el state no se reutiliza', async () => {
  const loc = new URL((await get('/api/mp/conectar')).headers.get('location'));
  const st = loc.searchParams.get('state');
  const ok = await get(`/api/mp/callback?code=abc&state=${st}`);
  assert.equal(ok.status, 302);
  assert.equal(ok.headers.get('location'), '/');
  const e = (await get('/api/mp/estado')).json;
  assert.deepEqual([e.conectado, e.via, e.userId], [true, 'oauth', 123]);
  assert.equal((await get(`/api/mp/callback?code=abc&state=${st}`)).status, 400);
});

test('generar: crea la config si falta, descarga y parsea', async () => {
  const r = await get('/api/mp/generar?dias=7', { method: 'POST' });
  assert.equal(r.status, 200);
  const g = r.json;
  assert.equal(g.pasos[0].status, 404);
  assert.match(g.pasos[0].detalle, /not found/, 'muestra el error crudo de Mercado Pago');
  assert.ok(g.pasos.some((p) => /Crear configuración/.test(p.paso) && p.status === 201));
  assert.equal(g.archivo, 'liberaciones-poc-1.csv');
  assert.equal(g.total, 3);
  assert.equal(g.filas[1][3], 'Pago, cuota curso');
  assert.equal(g.filas[2][3], 'Retiro "banco"');
  assert.deepEqual([g.columnaSaldo, g.saldo], ['BALANCE_AMOUNT', '4000']);
});

test('segunda ejecución no recrea la config', async () => {
  const g = (await get('/api/mp/generar', { method: 'POST' })).json;
  assert.ok(!g.pasos.some((p) => /Crear configuración/.test(p.paso)));
  assert.equal(g.archivo, 'liberaciones-poc-2.csv');
});

test('dias fuera de rango se limita a 90', async () => {
  const g = (await get('/api/mp/generar?dias=500', { method: 'POST' })).json;
  const dia = (d) => d.toISOString().slice(0, 10);
  const esperado = dia(new Date(Date.now() - 90 * 864e5));
  assert.ok(g.pasos.some((p) => p.paso.includes('Pedir reporte ' + esperado)), 'rango de 90 días');
});

test('Host no permitido recibe 403', async () => {
  const status = await new Promise((ok, mal) => {
    const req = http.request({ host: '127.0.0.1', port: PUERTO, path: '/api/mp/estado', headers: { host: 'evil.test' } }, (res) => {
      res.resume();
      ok(res.statusCode);
    });
    req.on('error', mal);
    req.end();
  });
  assert.equal(status, 403);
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
