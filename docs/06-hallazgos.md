# Hallazgos de la prueba real

Verificados el 2026-12-11/12 contra la API real (`api.mercadopago.com`) con la **cuenta real del dueño de la aplicación**
(usuario `712933946`, sitio MLC, moneda CLP; `GET /users/me` la identifica como vendedor normal, no como usuario de prueba).
El `MP_ACCESS_TOKEN` de `.env.local` y de Vercel es el token de esa cuenta, y el OAuth en Vercel devolvió el mismo usuario.
Por eso las pruebas de escritura (crear y actualizar la configuración, pedir reportes manuales) quedaron en esa cuenta real.
Aún no se ha verificado con la cuenta de **otra persona** (pregunta 7).

| Pregunta | Resultado | Fecha |
|---|---|---|
| 1. OAuth con la redirect URL | **Funciona** en Vercel con `https://pocmercadopago.vercel.app/api/mp/callback`: tras iniciar sesión en una ventana de incógnito, la app quedó conectada como el usuario `712933946`. Con la redirect URL registrada como la raíz del sitio, Mercado Pago mostró «la aplicación no puede conectarse a tu cuenta», y la raíz no procesa el `code`. Con PKCE activado, la POC no funcionaría (no envía `code_challenge`). Pendiente: probar `http://localhost` | 2026-12-12 |
| 2. Formato de fechas | `begin_date`/`end_date` con formato `YYYY-MM-DDTHH:MM:SSZ` se aceptan (202). **La fecha final debe ser anterior a hoy**: con fin = hoy responde 400 `max_date_end_exceeded` (máximo: final del día anterior, `-03:00`). Mercado Pago normaliza el rango a la zona `-03:00` de la cuenta | 2026-12-12 |
| 3. Respuesta del POST de creación | 202 con `id` de tarea, `begin_date`, `end_date`, `created_from: "manual"`, `currency_id`. `GET /task/{id}` funciona: `status` pasa por `taken`, `data-check`, `data-pending` y `processed`, y trae `report_id`. El archivo aparece en `GET /list` con `id` = `report_id` y `file_name`. La app usa este vínculo (ya no compara listas antes/después) | 2026-12-12 |
| 4. Columna de saldo | Solo viene si se pide `BALANCE_AMOUNT` como columna en la config (se acepta, también con `PUT /config`). Es saldo **corrido** por fila. La fila final `RECORD_TYPE=total` trae `BALANCE_AMOUNT=0.00`: **no** es el saldo. Sin la columna, el CSV solo trae `initial_available_balance` y `total` en `NET_CREDIT_AMOUNT` | 2026-12-12 |
| 5. Columnas aceptadas | Aceptadas: `DATE`, `SOURCE_ID`, `EXTERNAL_REFERENCE`, `RECORD_TYPE`, `DESCRIPTION`, `NET_CREDIT_AMOUNT`, `NET_DEBIT_AMOUNT`, `BALANCE_AMOUNT`. **La config exige además** `include_withdrawal_at_end`, `execute_after_withdrawal` y `frequency`: sin el primero faltante responde 400 `invalid_execute_after_withdrawal`, y luego 400 `invalid_frequency`. Con `frequency` mensual la respuesta la devuelve como `daily` y `scheduled: false` (no genera reportes solo) | 2026-12-12 |
| 6. Tiempo de generación | Muy variable: 8 días tardaron ~2 s; 30 días tardaron 56–58 s en dos pruebas (`taken` → `data-check` → `data-pending` → `processed`). Una llamada de 45 s no alcanza: la app inicia el reporte y la pantalla consulta cada 3 s (hasta 10 min) | 2026-12-12 |
| 7. Cuenta de otra persona | Sin probar. El OAuth probado fue con la cuenta dueña de la aplicación | |
| 8. Duración y refresco del token | Sin probar (el `refresh_token` se guarda cifrado, no se usa) | |

## Otros datos
- El nombre del archivo lleva prefijo: `reserve-liberaciones-poc-manual-AAAA-MM-DD-HHMMSS.csv`.
- Sin BOM; separador `,`; decimales con punto (`21080.20`); fechas con zona (`-04:00`).
- `GET /config` sin configuración responde 404 `config_not_found_for_user`.

## Pendiente
- Contrastar el saldo del reporte con el «dinero disponible» que muestra la app de Mercado Pago, y probar con la cuenta de otra persona (preguntas 7 y 8).
