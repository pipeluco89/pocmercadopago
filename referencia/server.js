// POC: conectar una cuenta de Mercado Pago y recuperar el reporte de Liberaciones.
// Servidor local, sin dependencias (Node 18+). El token vive solo en memoria.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '.env');
for (const l of fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').split('\n') : []) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const { MP_CLIENT_ID, MP_CLIENT_SECRET, MP_ACCESS_TOKEN } = process.env;
const PORT = +process.env.PORT || 3000;
const API = process.env.MP_API_BASE || 'https://api.mercadopago.com';
const AUTH = process.env.MP_AUTH_BASE || 'https://auth.mercadopago.com';
const REDIRECT = process.env.MP_REDIRECT_URI || `http://localhost:${PORT}/callback`;
const oauthListo = !!(MP_CLIENT_ID && MP_CLIENT_SECRET);

const sesion = { token: MP_ACCESS_TOKEN || null, via: MP_ACCESS_TOKEN ? 'token' : null, userId: null, estado: null, verifier: null };

async function mp(metodo, ruta, cuerpo) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { accept: 'application/json', 'content-type': 'application/json', Authorization: 'Bearer ' + sesion.token },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const texto = await r.text();
  let body = texto;
  try { body = JSON.parse(texto); } catch {}
  return { status: r.status, body, texto };
}

function csv(texto) {
  texto = texto.replace(/^﻿/, '');
  const sep = (texto.split('\n')[0].match(/;/g) || []).length > (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const filas = []; let fila = [], cel = '', q = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (q) { if (c === '"') { if (texto[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += c; }
    else if (c === '"') q = true;
    else if (c === sep) { fila.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; fila.push(cel); cel = ''; if (fila.some(x => x !== '')) filas.push(fila); fila = []; }
    else cel += c;
  }
  if (cel !== '' || fila.length) { fila.push(cel); filas.push(fila); }
  return filas;
}

const recorte = v => (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 300);

async function generar(dias) {
  const pasos = [];
  const paso = (nombre, r) => pasos.push({ paso: nombre, status: r.status, detalle: r.status >= 400 ? recorte(r.body) : 'ok' });

  let r = await mp('GET', '/v1/account/release_report/config');
  paso('Leer configuración del reporte', r);
  if (r.status === 404 || (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403)) {
    r = await mp('POST', '/v1/account/release_report/config', {
      file_name_prefix: 'liberaciones-poc',
      display_timezone: 'GMT-03',
      columns: ['DATE', 'SOURCE_ID', 'EXTERNAL_REFERENCE', 'RECORD_TYPE', 'DESCRIPTION', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT'].map(key => ({ key }))
    });
    paso('Crear configuración (una sola vez por cuenta)', r);
  }
  if (r.status === 401 || r.status === 403) return { pasos, error: 'Mercado Pago rechazó el token (' + r.status + ').' };

  const nombres = x => (Array.isArray(x.body) ? x.body : x.body?.results || x.body?.data || []).map(f => f.file_name || f.name);
  const antes = new Set(nombres(await mp('GET', '/v1/account/release_report/list')));

  const fin = new Date(), ini = new Date(Date.now() - dias * 864e5);
  const dia = d => d.toISOString().slice(0, 10);
  r = await mp('POST', '/v1/account/release_report', { begin_date: dia(ini) + 'T00:00:00Z', end_date: dia(fin) + 'T23:59:59Z' });
  paso('Pedir reporte ' + dia(ini) + ' a ' + dia(fin), r);
  if (r.status >= 400) return { pasos, error: 'No se pudo pedir el reporte.' };

  let archivo = null;
  for (let i = 0; i < 24 && !archivo; i++) {
    await new Promise(ok => setTimeout(ok, 2500));
    const l = await mp('GET', '/v1/account/release_report/list');
    archivo = nombres(l).find(n => n && !antes.has(n)) || null;
  }
  pasos.push({ paso: 'Esperar archivo nuevo', status: archivo ? 200 : 408, detalle: archivo || 'No apareció en 60 s. Reintenta: puede tardar más.' });
  if (!archivo) return { pasos, error: 'El reporte aún no está listo.' };

  r = await mp('GET', '/v1/account/release_report/' + encodeURIComponent(archivo));
  paso('Descargar ' + archivo, r);
  if (r.status >= 400) return { pasos, error: 'No se pudo descargar el reporte.' };

  const filas = csv(r.texto);
  const [cab, ...datos] = filas;
  const iSaldo = cab.findIndex(c => /balance/i.test(c));
  const saldo = iSaldo >= 0 ? [...datos].reverse().map(f => f[iSaldo]).find(v => v) : null;
  return { pasos, archivo, cabecera: cab, filas: datos.slice(0, 100), total: datos.length, saldo, columnaSaldo: iSaldo >= 0 ? cab[iSaldo] : null };
}

const pagina = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
  .replace('__OAUTH__', oauthListo ? '1' : '0');

function json(res, code, obj) { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); }

http.createServer(async (req, res) => {
  const host = (req.headers.host || '').split(':')[0];
  if (host !== 'localhost' && host !== '127.0.0.1') return json(res, 403, { error: 'host no permitido' });
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(pagina); }
    if (url.pathname === '/api/estado') return json(res, 200, { conectado: !!sesion.token, via: sesion.via, userId: sesion.userId, oauth: oauthListo });
    if (url.pathname === '/conectar') {
      if (!oauthListo) return json(res, 400, { error: 'Falta MP_CLIENT_ID y MP_CLIENT_SECRET en .env' });
      sesion.estado = crypto.randomBytes(16).toString('hex');
      const u = new URL(AUTH + '/authorization');
      Object.entries({ client_id: MP_CLIENT_ID, response_type: 'code', platform_id: 'mp', state: sesion.estado, redirect_uri: REDIRECT })
        .forEach(([k, v]) => u.searchParams.set(k, v));
      res.writeHead(302, { location: u.toString() }); return res.end();
    }
    if (url.pathname === '/callback') {
      const code = url.searchParams.get('code');
      if (!code || !sesion.estado || url.searchParams.get('state') !== sesion.estado) return json(res, 400, { error: 'state inválido o falta code' });
      sesion.estado = null;
      const r = await fetch(API + '/oauth/token', {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ client_id: MP_CLIENT_ID, client_secret: MP_CLIENT_SECRET, code, grant_type: 'authorization_code', redirect_uri: REDIRECT })
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.access_token) return json(res, 400, { error: 'No se obtuvo el token', status: r.status, detalle: b.message || b.error });
      Object.assign(sesion, { token: b.access_token, via: 'oauth', userId: b.user_id });
      res.writeHead(302, { location: '/' }); return res.end();
    }
    if (url.pathname === '/api/desconectar' && req.method === 'POST') { Object.assign(sesion, { token: null, via: null, userId: null }); return json(res, 200, { ok: true }); }
    if (url.pathname === '/api/generar' && req.method === 'POST') {
      if (!sesion.token) return json(res, 401, { error: 'Conecta primero la cuenta.' });
      const dias = Math.min(Math.max(+url.searchParams.get('dias') || 30, 1), 90);
      return json(res, 200, await generar(dias));
    }
    json(res, 404, { error: 'no encontrado' });
  } catch (e) { json(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, '127.0.0.1', () => console.log(`POC lista: http://localhost:${PORT}`));
