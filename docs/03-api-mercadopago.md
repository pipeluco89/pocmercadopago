# API de Mercado Pago: lo verificado y lo pendiente

Base: `https://api.mercadopago.com`. Autenticación: `Authorization: Bearer <access_token>`.

## OAuth (authorization code)
| Paso | Detalle |
|---|---|
| Autorizar | Redirigir a `https://auth.mercadopago.com/authorization?client_id=APP_ID&response_type=code&platform_id=mp&state=RANDOM&redirect_uri=URL` |
| Retorno | La redirect URL recibe `code` y `state`. Debe ser estática y estar registrada igual en la aplicación |
| Token | `POST /oauth/token` con `client_id`, `client_secret`, `code`, `grant_type=authorization_code`, `redirect_uri` |
| Respuesta | `access_token`, `refresh_token`, `user_id`, `scope` (`read write offline_access`), `expires_in` (180 días por defecto) |
| Refresco | `POST /oauth/token` con `grant_type=refresh_token` |
| PKCE | Si se activa en la aplicación, exige `code_challenge` y `code_method`; la POC parte sin PKCE |

## Reporte de Liberaciones
| Operación | Método y ruta |
|---|---|
| Crear config (una vez por cuenta) | `POST /v1/account/release_report/config` |
| Leer / actualizar config | `GET` / `PUT /v1/account/release_report/config` |
| Crear reporte manual | `POST /v1/account/release_report` |
| Estado de tarea | `GET /v1/account/release_report/task/{task-id}` |
| Listar reportes | `GET /v1/account/release_report/list` |
| Buscar reportes | `GET /v1/account/release_report/search` |
| Descargar | `GET /v1/account/release_report/{file_name}` (CSV o XLSX) |
| Programar / desactivar | `POST` / `DELETE /v1/account/release_report/schedule` |

Cuerpo de ejemplo de la configuración (de la documentación):
```json
{
  "file_name_prefix": "release-report-USER_ID",
  "include_withdrawal_at_end": true,
  "execute_after_withdrawal": false,
  "display_timezone": "GMT-04",
  "frequency": { "hour": 0, "type": "monthly", "value": 1 },
  "columns": [{ "key": "DATE" }, { "key": "SOURCE_ID" }, { "key": "EXTERNAL_REFERENCE" }]
}
```
Columnas del glosario mencionadas: `DATE`, `SOURCE_ID`, `EXTERNAL_REFERENCE`, `RECORD_TYPE`, `BALANCE_AMOUNT`.
Tipos de registro: `initial_available_balance`, `release`, `total`, `available_balance`.

## Por confirmar
- Cuerpo exacto de `POST /v1/account/release_report`. En un ejemplo de otro reporte se usa
  `{"begin_date": "2019-05-01T00:00:00Z", "end_date": "2019-06-01T00:00:00Z"}`.
  Referencia: https://www.mercadopago.com.ar/developers/en/reference/releases-report/create-report/post
- Lista exacta de claves de columnas válidas (glosario de campos del reporte).
- Si `BALANCE_AMOUNT` se puede pedir como columna o solo aparece según el tipo de registro.

## Advertencias
- El saldo del reporte "es solo informativo y no debe considerarse prueba de saldo" según la documentación.
- El endpoint antiguo `GET /users/{id}/mercadopago_account/balance` responde 403 a apps OAuth (reportado por
  desarrolladores) y se está dando de baja: **no usarlo**.
- El reporte de "Dinero disponible" se deshabilitó el 1 de marzo de 2022; usar Liberaciones.
- La documentación en mercadopago.cl no se pudo leer desde la herramienta de investigación; confirmar ahí los detalles para Chile.

## Fuentes
- https://www.mercadopago.com.ar/developers/en/reference/reports/overview
- https://www.mercadopago.cl/developers/en/docs/security/oauth/creation
- https://mercadopago.cl/developers/en/reference/oauth/_oauth_token/post
- https://mercadopago.cl/developers/en/docs/reports/released-money/api
