# Despliegue en Vercel + Supabase

## Qué cambia respecto a local
| Local | Vercel |
|---|---|
| Token en memoria (`globalThis`) | Tabla `mp_conexion` en Supabase, **cifrada** con AES-256-GCM (`MP_CRYPTO_KEY`) |
| `state` en memoria | `state` en cookie `httpOnly` (`mp_state`, `SameSite=Lax`, `Secure` si la redirect URI es https) |
| `localhost` | `proxy.ts` solo atiende los `Host` de `MP_HOSTS_PERMITIDOS` |
| Espera del archivo hasta 60 s | `maxDuration = 60` y espera de 45 s (plan gratuito) |

La base nunca ve el token en claro. La tabla tiene RLS activo y sin políticas: solo el servidor (service role) puede leerla.
Migración: `supabase/migrations/20261211000000_mp_conexion.sql` (ya aplicada al proyecto `pocmercadopago`).

## Variables de entorno en Vercel (Project Settings > Environment Variables)
| Variable | Valor |
|---|---|
| `MP_CLIENT_ID` | App ID de la aplicación de Mercado Pago |
| `MP_CLIENT_SECRET` | Client Secret (requiere activar credenciales de producción) |
| `MP_REDIRECT_URI` | `https://TU-DOMINIO/api/mp/callback`, igual a la registrada en el panel de Mercado Pago |
| `MP_HOSTS_PERMITIDOS` | Opcional en Vercel: ya se aceptan solos `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL` y `VERCEL_URL`. Úsala para un dominio propio (`TU-DOMINIO`, se tolera `https://` y puerto) |
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio. **Secreta**: marcarla como sensible |
| `MP_CRYPTO_KEY` | 32 bytes en base64 (ver `.env.example`) |

No definir `MP_ACCESS_TOKEN` en Vercel salvo que se quiera la conexión rápida por token.

## Pasos
1. Importar el repositorio en Vercel (rama `poc-inicial` o la que se use como producción).
2. Cargar las variables y desplegar. Anotar el dominio de producción.
3. Registrar `https://TU-DOMINIO/api/mp/callback` en las URLs de redireccionamiento de la aplicación de Mercado Pago.
4. Abrir la app, pulsar **Conectar con Mercado Pago** y comprobar que el estado queda «Conectado por OAuth».

## Acceso
La app no tiene login propio. En el plan gratuito de Vercel se confía en la protección de despliegue de Vercel.
**Verificar tras desplegar** abriendo el dominio de producción en una ventana de incógnito: si carga sin pedir acceso,
cualquiera con la URL puede ver el reporte o reconectar la cuenta.

## Pendiente / no verificado
- Guardado en Supabase probado en local (2026-12-12) con el Mercado Pago simulado: conectar, cifrado en la base, persistencia tras reiniciar, reporte y desconectar. Sin probar aún con OAuth real ni desde Vercel.
- Refresco del token (`refresh_token`): se guarda cifrado, pero aún no se usa.
- Las URL de preview de Vercel cambian en cada despliegue: el host se acepta solo, pero no sirven como redirect URL de Mercado Pago.
- Si ves «Host no permitido: «x»», el mensaje indica qué host llegó: agrégalo a `MP_HOSTS_PERMITIDOS` y vuelve a desplegar (las variables se leen al desplegar).
- Si el reporte tarda más de 45 s en estar listo, `generar` responde «aún no está listo» y hay que reintentar (pide otro reporte).
