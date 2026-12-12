// Cifrado de tokens en reposo: AES-256-GCM con la clave de MP_CRYPTO_KEY (32 bytes en base64).
// Formato: v1.<iv>.<tag>.<cifrado>, todo en base64. Solo servidor (lee una variable de entorno privada).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function clave(claveB64: string | undefined): Buffer {
  if (!claveB64) throw new Error('Falta MP_CRYPTO_KEY (32 bytes en base64).');
  const k = Buffer.from(claveB64, 'base64');
  if (k.length !== 32) throw new Error('MP_CRYPTO_KEY debe ser de 32 bytes en base64.');
  return k;
}

export function cifrar(texto: string, claveB64 = process.env.MP_CRYPTO_KEY): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave(claveB64), iv);
  const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), cifrado.toString('base64')].join('.');
}

export function descifrar(valor: string, claveB64 = process.env.MP_CRYPTO_KEY): string {
  const [version, iv, tag, cifrado] = valor.split('.');
  if (version !== 'v1' || !iv || !tag || !cifrado) throw new Error('Formato de token cifrado desconocido.');
  const d = createDecipheriv('aes-256-gcm', clave(claveB64), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(cifrado, 'base64')), d.final()]).toString('utf8');
}
