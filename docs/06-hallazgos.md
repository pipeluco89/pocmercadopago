# Hallazgos de la prueba real

Verificados el 2026-12-11/12 contra la API real (`api.mercadopago.com`) con el token de la **cuenta de prueba** de la
aplicación (sitio MLC, moneda CLP). El error de configuración también apareció en Vercel, con una conexión que
no se sabe si fue OAuth o el token de `MP_ACCESS_TOKEN`.
Aún no se ha verificado con datos de una cuenta real con movimientos propios.

| Pregunta | Resultado | Fecha |
|---|---|---|
| 1. OAuth con la redirect URL | **Sin confirmar.** Mercado Pago mostró «la aplicación no puede conectarse a tu cuenta» con la redirect URL registrada como la raíz del sitio (`https://pocmercadopago.vercel.app/`). La ruta correcta es `https://pocmercadopago.vercel.app/api/mp/callback` (la raíz no procesa el `code`). Con PKCE activado, la POC no funcionaría (no envía `code_challenge`). Pendiente: reintentar con la ruta correcta y probar `http://localhost` | 2026-12-12 |
| 2. Formato de fechas | `begin_date`/`end_date` con formato `YYYY-MM-DDTHH:MM:SSZ` se aceptan (202). **La fecha final debe ser anterior a hoy**: con fin = hoy responde 400 `max_date_end_exceeded` (máximo: final del día anterior, `-03:00`). Mercado Pago normaliza el rango a la zona `-03:00` de la cuenta | 2026-12-12 |
| 3. Respuesta del POST de creación | 202 con `id` de tarea, `begin_date`, `end_date`, `created_from: "manual"`, `currency_id`. `GET /task/{id}` funciona: `status` pasa por `taken`, `data-pending` y `processed`, y trae `report_id`. El archivo aparece en `GET /list` con `file_name` | 2026-12-12 |
| 4. Columna de saldo | Solo viene si se pide `BALANCE_AMOUNT` como columna en la config (se acepta, también con `PUT /config`). Es saldo **corrido** por fila. La fila final `RECORD_TYPE=total` trae `BALANCE_AMOUNT=0.00`: **no** es el saldo. Sin la columna, el CSV solo trae `initial_available_balance` y `total` en `NET_CREDIT_AMOUNT` | 2026-12-12 |
| 5. Columnas aceptadas | Aceptadas: `DATE`, `SOURCE_ID`, `EXTERNAL_REFERENCE`, `RECORD_TYPE`, `DESCRIPTION`, `NET_CREDIT_AMOUNT`, `NET_DEBIT_AMOUNT`, `BALANCE_AMOUNT`. **La config exige además** `include_withdrawal_at_end`, `execute_after_withdrawal` y `frequency`: sin el primero faltante responde 400 `invalid_execute_after_withdrawal`, y luego 400 `invalid_frequency`. Con `frequency` mensual la respuesta la devuelve como `daily` y `scheduled: false` (no genera reportes solo) | 2026-12-12 |
| 6. Tiempo de generación | Muy variable: 8 días tardaron ~2 s; 30 días tardaron ~60 s (`taken` → `data-pending` → archivo). La espera de 45 s de Vercel puede no alcanzar. Ver «Pendiente» | 2026-12-12 |
| 7. Cuenta de otra persona | Sin probar | |
| 8. Duración y refresco del token | Sin probar (el `refresh_token` se guarda cifrado, no se usa) | |

## Otros datos
- El nombre del archivo lleva prefijo: `reserve-liberaciones-poc-manual-AAAA-MM-DD-HHMMSS.csv`.
- Sin BOM; separador `,`; decimales con punto (`21080.20`); fechas con zona (`-04:00`).
- `GET /config` sin configuración responde 404 `config_not_found_for_user`.

## Pendiente
- **Espera del archivo**: pasar a un modelo «iniciar» + «consultar» (el navegador consulta `task/{id}` cada pocos segundos) en vez de bloquear una sola llamada de 45 s. Hoy, si no está listo a tiempo, reintentar pide otro reporte.
- Probar con una cuenta con movimientos reales y con la de otra persona (preguntas 7 y 8).
