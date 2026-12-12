-- Solo el servidor (service role) accede a la tabla. anon y authenticated siguen sin permisos.
-- Necesario porque en este proyecto service_role no recibía SELECT/INSERT/UPDATE/DELETE por defecto.
grant select, insert, update, delete on public.mp_conexion to service_role;
