import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { cifrar, descifrar } from '../lib/cripto.ts';

const clave = randomBytes(32).toString('base64');

test('cifrar y descifrar devuelven el original', () => {
  assert.equal(descifrar(cifrar('APP_USR-123-abc', clave), clave), 'APP_USR-123-abc');
});

test('el texto cifrado no contiene el original y cambia en cada cifrado', () => {
  const a = cifrar('APP_USR-123-abc', clave);
  assert.ok(!a.includes('APP_USR'));
  assert.notEqual(a, cifrar('APP_USR-123-abc', clave));
});

test('una clave distinta no descifra', () => {
  const otra = randomBytes(32).toString('base64');
  assert.throws(() => descifrar(cifrar('secreto', clave), otra));
});

test('un valor alterado no descifra (integridad)', () => {
  const partes = cifrar('secreto', clave).split('.');
  partes[3] = Buffer.from('alterado-alterado').toString('base64');
  assert.throws(() => descifrar(partes.join('.'), clave));
});

test('exige una clave de 32 bytes', () => {
  assert.throws(() => cifrar('x', undefined), /MP_CRYPTO_KEY/);
  assert.throws(() => cifrar('x', Buffer.from('corta').toString('base64')), /32 bytes/);
});
