# Plan de tareas

Marcar cada una al terminar. Pedir a Claude Code una tarea a la vez.

## 0. Preparación
- [x] Crear aplicación en el panel de desarrolladores de Mercado Pago (guardar Client ID, Client Secret y token de producción). Creada: «TesoreriaTransparentePOC», App ID 1817892423959783, sitio MLC. Falta copiar Client Secret y token desde el panel (a `.env.local`).
- [ ] Decidir y registrar la redirect URL (si no acepta http://localhost, túnel https).
- [x] `npx create-next-app@latest` (TypeScript, App Router). Copiar `CLAUDE.md` y `docs/` a la raíz.

## 1. Cliente de Mercado Pago (`lib/mp.ts`)
- [x] Función `mp(metodo, ruta, cuerpo)` con token desde sesión de servidor y errores crudos.
- [x] Almacén en memoria del token (módulo singleton), con `via`, `userId`.

## 2. OAuth
- [x] `GET /api/mp/conectar`: genera `state`, redirige a autorizar.
- [x] `GET /api/mp/callback`: valida `state`, intercambia `code`, guarda token, redirige a `/`.
- [x] `POST /api/mp/desconectar`.
- [x] Soporte alternativo de `MP_ACCESS_TOKEN` por entorno.

## 3. Reporte
- [x] `POST /api/mp/generar?dias=N` implementando el flujo de `docs/02-spec-poc.md`.
- [x] Parser CSV (comillas, `,` y `;`, BOM). Ver `referencia/server.js`.
- [x] Detección de columna de saldo y último valor.

## 4. Interfaz (`app/page.tsx`)
- [x] Estado de conexión, botones, panel de pasos, resumen y tabla.
- [x] Aviso "saldo informativo, no prueba de saldo".

## 5. Pruebas
- [x] Simulado de Mercado Pago (`referencia/mock_mp.js`) y pruebas de: state malo, config ausente, segunda ejecución, CSV con comas y comillas.
- [x] Verificar que ningún token aparece en respuestas ni logs.

## 6. Prueba real
- [ ] Ejecutar con la cuenta propia y responder las 8 preguntas de `docs/02-spec-poc.md`.
- [ ] Anotar resultados en `docs/06-hallazgos.md`.
- [ ] Decidir: ¿Mercado Pago sirve como fuente "verificada automáticamente"? ¿Qué falta para la fase 2?
