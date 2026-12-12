import test from 'node:test';
import assert from 'node:assert/strict';
import { parsearCsv, detectarSaldo } from '../lib/csv.ts';

test('comas y comillas dentro de campos', () => {
  const f = parsearCsv('A,B,C\n1,"Pago, cuota curso",3\n4,"Retiro ""banco""",6\n');
  assert.deepEqual(f[1], ['1', 'Pago, cuota curso', '3']);
  assert.deepEqual(f[2], ['4', 'Retiro "banco"', '6']);
});

test('separador punto y coma', () => {
  assert.deepEqual(parsearCsv('A;B\n1;2\n'), [['A', 'B'], ['1', '2']]);
});

test('BOM y saltos CRLF', () => {
  assert.deepEqual(parsearCsv('\uFEFFA,B\r\n1,2\r\n'), [['A', 'B'], ['1', '2']]);
});

test('sin salto final y sin filas vacías', () => {
  assert.deepEqual(parsearCsv('A,B\n\n1,2'), [['A', 'B'], ['1', '2']]);
});

test('saldo: último valor no vacío de la columna balance', () => {
  const r = detectarSaldo(['DATE', 'BALANCE_AMOUNT'], [['d1', '1.000'], ['d2', ''], ['d3', '4000'], ['d4', '']]);
  assert.deepEqual(r, { columnaSaldo: 'BALANCE_AMOUNT', saldo: '4000' });
});

test('saldo: ignora la fila total, cuyo BALANCE_AMOUNT viene en 0.00 (comportamiento real de Mercado Pago)', () => {
  const cab = ['DATE', 'RECORD_TYPE', 'NET_CREDIT_AMOUNT', 'BALANCE_AMOUNT'];
  const datos = [
    ['2026-11-10', 'initial_available_balance', '3080.20', '3080.20'],
    ['2026-12-01', 'release', '18000.00', '21080.20'],
    ['', 'total', '21080.20', '0.00'],
  ];
  assert.deepEqual(detectarSaldo(cab, datos), { columnaSaldo: 'BALANCE_AMOUNT', saldo: '21080.20' });
});

test('saldo: sin columna de saldo', () => {
  assert.deepEqual(detectarSaldo(['DATE', 'SOURCE_ID'], [['d', '1']]), { columnaSaldo: null, saldo: null });
});
