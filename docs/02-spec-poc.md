# Especificación de la POC

## Historia
Como tesorero conecto mi cuenta de Mercado Pago y veo el reporte de Liberaciones de los últimos días con su saldo,
para comprobar que Mercado Pago entrega lo necesario para cuadrar la tesorería.

## Fase 1 (esta POC)

### Pantalla única
1. Estado de conexión (conectado por OAuth o por token del `.env`).
2. Botón **Conectar con Mercado Pago** (OAuth) y **Desconectar**.
3. Campo "últimos N días" (1 a 90, por defecto 30) y botón **Generar y traer reporte**.
4. Panel de pasos con estado HTTP de cada llamada (depuración) y error crudo si falla.
5. Resumen: archivo, número de filas, saldo si hay columna de saldo, con aviso "informativo, no prueba de saldo".
6. Tabla con las primeras 100 filas.

### Flujo del servidor al generar
1. `GET config`. Si no existe (404), `POST config` con las columnas mínimas.
2. Guardar los nombres de archivos existentes (`GET list`).
3. `POST` crear reporte con `begin_date` y `end_date`.
4. Esperar hasta 60 s a que aparezca un archivo nuevo en `list` (o consultar `task/{id}` si la respuesta trae id).
5. `GET` descargar el archivo y parsearlo (CSV, separador `,` o `;`, comillas, BOM).
6. Devolver pasos, cabecera, filas, total y saldo.

### Criterios de aceptación
- [ ] Conecta con OAuth y también con token de `.env`.
- [ ] El `state` se valida; uno incorrecto se rechaza.
- [ ] Ningún token aparece en respuestas del servidor, logs ni código del navegador.
- [ ] Crea la configuración solo si falta; la segunda ejecución no la recrea.
- [ ] Muestra el error crudo de Mercado Pago ante 4xx/5xx.
- [ ] Parsea correctamente comas y comillas dentro de campos.
- [ ] Pruebas automáticas pasan contra el simulado.
- [ ] Verificado con la cuenta real y documentado en `docs/06-hallazgos.md`.

## Preguntas que la POC debe responder (con la cuenta real)
1. ¿Funciona OAuth con la redirect URL elegida? ¿Acepta `http://localhost` o exige https?
2. ¿El `POST` de creación acepta `begin_date`/`end_date` como `YYYY-MM-DDT00:00:00Z`?
3. ¿Qué devuelve el `POST` de creación (id de tarea)? ¿Sirve `task/{id}` para esperar?
4. ¿El reporte trae columna de saldo o solo se puede reconstruir sumando?
5. ¿Qué columnas aceptan realmente la configuración?
6. ¿Cuánto tarda en estar listo el archivo?
7. ¿Se puede generar para una cuenta conectada por OAuth de **otra persona** (distinto de la dueña de la aplicación)?
8. ¿Cuánto dura el access token y funciona `refresh_token`?

## Fase 2 (no construir aún)
Tokens cifrados por curso en Supabase, refresco automático, tabla de verificaciones con `fuente`,
`verificado_at`, saldo banco vs saldo app y diferencia; marca "verificado automáticamente" en la UI.

```sql
create table verificaciones_saldo (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references cursos(id),
  verificado_at timestamptz not null default now(),
  fuente text not null check (fuente in ('manual','cartola','extension','mercadopago')),
  saldo_externo bigint not null,
  saldo_app bigint not null,
  diferencia bigint generated always as (saldo_externo - saldo_app) stored
);
```
(Ajustar a las tablas reales; falta definir RLS.)
