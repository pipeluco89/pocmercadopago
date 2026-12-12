-- Conexión de Mercado Pago de la POC (una fila, clave 'poc').
-- Los tokens se guardan CIFRADOS por la aplicación (AES-256-GCM, MP_CRYPTO_KEY): la base nunca ve el token en claro.
-- RLS activo y sin políticas: solo el servidor (service role) puede leer o escribir.
create table public.mp_conexion (
  clave text primary key,
  via text not null check (via in ('oauth', 'token')),
  user_id text,
  token_cifrado text not null,
  refresh_cifrado text,
  expira_at timestamptz,
  actualizado_at timestamptz not null default now()
);

alter table public.mp_conexion enable row level security;
revoke all on public.mp_conexion from anon, authenticated;

comment on table public.mp_conexion is 'Token OAuth de Mercado Pago cifrado por la app. Solo accesible con service role.';
