# Seguridad

## Reglas de la POC
- Tokens y secret solo en el servidor y en memoria; nunca en logs, respuestas, URL ni `localStorage`.
- `state` aleatorio por intento de OAuth, validado en el retorno.
- Servidor local solo en `127.0.0.1` y validación del encabezado `Host`.
- `.env.local` fuera de git; `.gitignore` incluye `.env*` salvo `.env.example`.
- Al fallar, mostrar el cuerpo de error de Mercado Pago pero **nunca** el encabezado `Authorization`.

## Para la fase 2
- Cifrar tokens en reposo (Supabase Vault o cifrado de aplicación) y acceso solo desde el servidor.
- Rotar y revocar: el tesorero puede desconectar; al desconectar, borrar el token.
- Registrar quién conectó, cuándo y cada sincronización (auditoría inmutable).
- Consentimiento explícito y datos mínimos. La Ley 21.719 de datos personales entra en vigencia el 15 de octubre de 2027
  (la Ley 21.855 la postergó); conviene diseñar desde ya con esa base.
- El saldo verificado es una señal, no una garantía: combinar con aprobación de egresos por una segunda persona,
  boletas, historial visible y revisión mensual del presidente.
