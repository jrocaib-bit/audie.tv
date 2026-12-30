-- Suscripciones de Apple en public.subscription_status. Escrita, no aplicada.
--
-- Orden de despliegue: esta migración va ANTES que el código web que lee `expires_at` y `revoked_at`.
-- Sin las columnas, esas lecturas fallan y nadie tendría acceso Premium, tampoco las concesiones manuales.
--
-- Regla única de acceso, igual que en apps/web/src/lib/es-premium.ts:
--   status = 'active' and (expires_at is null or expires_at > now()) and revoked_at is null

alter table public.subscription_status
  add column if not exists source text,
  add column if not exists product_id text,
  add column if not exists original_transaction_id text,
  add column if not exists latest_transaction_id text,
  add column if not exists expires_at timestamptz,
  add column if not exists environment text check (environment in ('Production', 'Sandbox')),
  add column if not exists revoked_at timestamptz,
  add column if not exists auto_renew_status boolean;

-- Lo que ya estaba activo se concedió a mano: no caduca y Apple no lo puede retirar.
update public.subscription_status
set source = 'concesion_manual', expires_at = null
where status = 'active' and source is null;

-- Una suscripción de Apple solo puede abrir una cuenta.
create unique index if not exists subscription_status_original_transaction_id_key
  on public.subscription_status (original_transaction_id)
  where original_transaction_id is not null;

-- Contenido de un capítulo: adelanto para todos, el resto solo con suscripción vigente.
create or replace function public.libros_capitulo_contenido(p_libro_id text, p_capitulo_clave text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select c.json_contenido
  from public.libros_capitulos c
  join public.libros l on l.id = c.libro_id
  where c.libro_id = p_libro_id
    and c.capitulo_clave = p_capitulo_clave
    and l.estado in ('completo', 'publicado')
    and (
      c.es_adelanto
      or exists (
        select 1 from public.subscription_status s
        where s.user_id = (select auth.uid())
          and s.status = 'active'
          and (s.expires_at is null or s.expires_at > now())
          and s.revoked_at is null
      )
    );
$$;

revoke all on function public.libros_capitulo_contenido(text, text) from public;
grant execute on function public.libros_capitulo_contenido(text, text) to anon, authenticated;

-- Solo la service role escribe el estado de la suscripción.
revoke insert, update, delete on table public.subscription_status from public;
revoke insert, update, delete on table public.subscription_status from anon;
revoke insert, update, delete on table public.subscription_status from authenticated;
