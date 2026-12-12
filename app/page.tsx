'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Paso, ResultadoLiberaciones } from '@/lib/liberaciones';
import styles from './page.module.css';

interface Estado {
  conectado: boolean;
  via: 'oauth' | 'token' | null;
  userId: string | number | null;
  oauth: boolean;
}

export default function Home() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [dias, setDias] = useState(30);
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoLiberaciones | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  const refrescar = useCallback(async () => {
    try {
      setEstado(await (await fetch('/api/mp/estado')).json());
    } catch {
      setEstado(null);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    fetch('/api/mp/estado')
      .then((r) => r.json())
      .then((e: Estado) => vigente && setEstado(e))
      .catch(() => vigente && setEstado(null));
    return () => {
      vigente = false;
    };
  }, []);

  async function desconectar() {
    await fetch('/api/mp/desconectar', { method: 'POST' });
    setResultado(null);
    setFallo(null);
    await refrescar();
  }

  async function generar() {
    setCargando(true);
    setResultado(null);
    setFallo(null);
    try {
      const d = Math.min(Math.max(Math.floor(dias) || 30, 1), 90);
      const r = await fetch('/api/mp/generar?dias=' + d, { method: 'POST' });
      const datos = (await r.json()) as ResultadoLiberaciones;
      if (datos.pasos) setResultado(datos);
      else setFallo(datos.error ?? 'Respuesta inesperada del servidor.');
    } catch (e) {
      setFallo('No se pudo llamar al servidor: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setCargando(false);
      refrescar();
    }
  }

  const textoEstado = !estado
    ? 'Cargando…'
    : estado.conectado
      ? estado.via === 'oauth'
        ? `Conectado por OAuth (usuario ${estado.userId ?? 'desconocido'})`
        : 'Conectado con el token de la variable MP_ACCESS_TOKEN (no es OAuth)'
      : 'No conectado';
  const faltaOauth = estado && !estado.oauth;

  return (
    <main className={styles.main}>
      <h1>POC: reporte de Liberaciones de Mercado Pago</h1>
      <p className={styles.aviso} role="note">
        El saldo del reporte es <strong>informativo</strong>: no es prueba de saldo.
      </p>

      <section className={styles.seccion} aria-label="Conexión">
        <p className={estado?.conectado ? styles.ok : undefined}>{textoEstado}</p>
        <div className={styles.fila}>
          {estado && estado.via !== 'oauth' && estado.oauth && (
            <a className={styles.boton} href="/api/mp/conectar">
              Conectar mi cuenta de Mercado Pago (OAuth)
            </a>
          )}
          {estado?.conectado && estado.via === 'oauth' && (
            <button className={styles.boton} onClick={desconectar}>
              Desconectar
            </button>
          )}
        </div>
        {estado?.via === 'token' && estado.oauth && (
          <p>Pulsa «Conectar» para probar el OAuth: la conexión OAuth tiene prioridad sobre el token de la variable.</p>
        )}
        {faltaOauth && (
          <p className={styles.mal}>
            OAuth no disponible: faltan las variables MP_CLIENT_ID y MP_CLIENT_SECRET en el servidor.
          </p>
        )}
      </section>

      <section className={styles.seccion} aria-label="Generar reporte">
        <div className={styles.fila}>
          <label>
            Últimos{' '}
            <input
              className={styles.dias}
              type="number"
              min={1}
              max={90}
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
            />{' '}
            días
          </label>
          <button className={styles.boton} onClick={generar} disabled={!estado?.conectado || cargando}>
            {cargando ? 'Generando…' : 'Generar y traer reporte'}
          </button>
        </div>
        {cargando && <p>Generando… puede tardar hasta un minuto.</p>}
      </section>

      {fallo && <p className={styles.mal}>{fallo}</p>}

      {resultado && (
        <>
          <section className={styles.seccion} aria-label="Pasos">
            <h2>Pasos</h2>
            <pre className={styles.pasos}>
              {resultado.pasos.map((p: Paso, i: number) => (
                <div key={i} className={p.status < 400 ? styles.ok : styles.mal}>
                  {p.status} {p.paso}
                  {p.detalle && p.detalle !== 'ok' ? ' → ' + p.detalle : ''}
                </div>
              ))}
              {resultado.error && <div className={styles.mal}>{resultado.error}</div>}
            </pre>
          </section>

          {resultado.cabecera && resultado.filas && (
            <section className={styles.seccion} aria-label="Resumen">
              <h2>Resumen</h2>
              <ul>
                <li>Archivo: {resultado.archivo}</li>
                <li>Filas: {resultado.total}</li>
                <li>
                  {resultado.columnaSaldo
                    ? `Saldo (${resultado.columnaSaldo}) en la última fila con dato: ${resultado.saldo ?? 'sin dato'}`
                    : 'El reporte no trae columna de saldo.'}
                </li>
              </ul>
              <p className={styles.aviso}>Saldo informativo, no prueba de saldo.</p>
              <div className={styles.tabla}>
                <table>
                  <thead>
                    <tr>
                      {resultado.cabecera.map((c, i) => (
                        <th key={i}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.filas.map((f, i) => (
                      <tr key={i}>
                        {f.map((v, j) => (
                          <td key={j}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {resultado.total !== undefined && resultado.total > resultado.filas.length && (
                <p>Se muestran las primeras {resultado.filas.length} filas.</p>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
