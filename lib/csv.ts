// Parser CSV mínimo: BOM, separador `,` o `;` (se detecta en la cabecera), comillas con "" escapadas.

export function parsearCsv(texto: string): string[][] {
  texto = texto.replace(/^\uFEFF/, '');
  const primera = texto.split('\n')[0] ?? '';
  const puntoComa = (primera.match(/;/g) || []).length;
  const coma = (primera.match(/,/g) || []).length;
  const sep = puntoComa > coma ? ';' : ',';

  const filas: string[][] = [];
  let fila: string[] = [];
  let cel = '';
  let entreComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          cel += '"';
          i++;
        } else entreComillas = false;
      } else cel += c;
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === sep) {
      fila.push(cel);
      cel = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(cel);
      cel = '';
      if (fila.some((x) => x !== '')) filas.push(fila);
      fila = [];
    } else cel += c;
  }
  if (cel !== '' || fila.length) {
    fila.push(cel);
    if (fila.some((x) => x !== '')) filas.push(fila);
  }
  return filas;
}

/**
 * Busca una columna cuyo nombre contenga "balance" y devuelve el último valor no vacío.
 * Se ignoran las filas RECORD_TYPE = "total": verificado contra la API real, su BALANCE_AMOUNT viene en 0.00
 * y no es el saldo (el saldo corrido está en las filas initial_available_balance y release).
 * Es informativo: no prueba de saldo.
 */
export function detectarSaldo(cabecera: string[], datos: string[][]) {
  const i = cabecera.findIndex((c) => /balance/i.test(c));
  if (i < 0) return { columnaSaldo: null, saldo: null };
  const t = cabecera.findIndex((c) => /^record_type$/i.test(c.trim()));
  const filas = t < 0 ? datos : datos.filter((f) => (f[t] ?? '').trim().toLowerCase() !== 'total');
  const ultimo = [...filas].reverse().map((f) => f[i]).find((v) => v);
  return { columnaSaldo: cabecera[i], saldo: ultimo ?? null };
}
