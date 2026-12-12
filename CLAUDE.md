# Tesorería Transparente: POC conexión Mercado Pago

Lee primero `docs/01-contexto.md` y `docs/02-spec-poc.md`. Trabaja siguiendo `docs/05-plan-tareas.md`.

## Objetivo de esta POC
Demostrar que una cuenta de Mercado Pago puede conectarse por OAuth y que desde el servidor se puede
recuperar el **reporte de Liberaciones** para cuadrar saldo y movimientos. Es una POC: no se integra aún a la app de tesorería.

## Stack
Next.js (App Router) + TypeScript, rutas de API en el servidor. Sin base de datos en la fase 1 (token en memoria).
Supabase queda para la fase 2 (ver `docs/02-spec-poc.md`, sección "Fase 2").

## Reglas
- Ningún access token, refresh token ni client secret llega al navegador, a logs ni al repositorio.
- `.env.local` nunca se commitea; solo `.env.example`.
- Todas las llamadas a Mercado Pago salen del servidor.
- Los endpoints de `docs/03-api-mercadopago.md` marcados "por confirmar" se verifican contra la cuenta real; no los des por ciertos.
- Si Mercado Pago responde algo distinto a lo documentado, muestra estado y cuerpo crudo en el panel de depuración y documenta el hallazgo en `docs/06-hallazgos.md`.
- El saldo del reporte es **informativo**, no prueba de saldo: la UI debe decirlo.
- Responde y escribe textos de interfaz en español de Chile.

## Comandos (a completar al crear el proyecto)
- `npm run dev`: desarrollo (http://localhost:3000), enlazado solo a 127.0.0.1; `proxy.ts` rechaza Hosts no permitidos (`MP_HOSTS_PERMITIDOS`)
- `npm test`: pruebas contra el Mercado Pago simulado (`referencia/mock_mp.js`); levantan su propia app en el puerto 3101 y no pueden correr con otro `next dev` activo en esta carpeta

## Referencia
`referencia/` contiene un prototipo en Node sin dependencias, probado contra un simulado. Úsalo para la lógica
(OAuth con `state`, creación de config, espera del archivo, parseo de CSV), no como arquitectura final.
