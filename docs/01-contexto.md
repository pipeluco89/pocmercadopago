# Contexto

## Producto
Tesorería Transparente: SaaS para la tesorería colaborativa de cursos escolares (Next.js + Tailwind + Supabase).
Roles: presidente, tesorero, secretario, apoderado, miembro. Cobros con Flow, Mercado Pago y Webpay.

## Problema
La app registra ingresos y egresos, pero el saldo real vive en otro lado (banco o Mercado Pago). Hay que cuadrar
lo que dice la app con lo que existe, y hacer visibles las diferencias, para dar certeza a los apoderados y prevenir fraudes.

## Principio de diseño
El dato debe llegar **desde la fuente al servidor sin pasar por las manos del tesorero**. Lo que el tesorero sube
a mano (cartola, CSV, extensión de navegador) es "declarado, no verificado".

| Fuente | Verificable | Estado |
|---|---|---|
| Mercado Pago por OAuth (esta POC) | Sí, el servidor consulta directo | POC |
| Agregador bancario (Fintoc, Floid, Boufin) | Sí | Futuro |
| Extensión Chrome / cartola subida | No (manipulable) | Respaldo |
| Finanzas Abiertas CMF | Sí | Desde 2027-2028, no bloquea el lanzamiento |

Lo prometible es **detectar y hacer visibles** diferencias, no impedir todo fraude.

## Fuera de alcance de esta POC
Bancos, extensión de Chrome, Finanzas Abiertas, conciliación automática, roles, pagos, multi-tenant.
