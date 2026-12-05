-- Historial de versiones y papelera de workspace_items.
--
-- Cada vez que un registro se modifica o se borra, un trigger guarda la versión anterior
-- en public.workspace_versiones. Nadie puede escribir ni borrar esa tabla desde la app:
-- solo el trigger la llena, así que sirve también como rastro de auditoría.
--   · Papelera: versiones con operacion = 'DELETE' y restaurado nulo (la app muestra 90 días).
--   · Versiones anteriores: operacion = 'UPDATE'. Para no guardar una copia por cada
--     autoguardado, dentro de una misma sesión de edición (10 minutos, mismo autor) solo
--     se guarda el estado de antes de empezar.
-- Restaurar = volver a guardar el dato en workspace_items con los permisos normales
-- (RLS de workspace_items). Al reinsertarse, el trigger marca la baja como restaurada.
-- Se conserva 7 años (la ley pide 6); public.purgar_versiones() borra lo más viejo.

create table if not exists public.workspace_versiones (
  vid        bigint generated always as identity primary key,
  user_id    uuid not null,
  kind       text not null,
  id         text not null,
  data       jsonb not null,
  operacion  text not null check (operacion in ('UPDATE', 'DELETE')),
  autor      uuid,
  creado     timestamptz not null default now(),
  restaurado timestamptz
);

create index if not exists workspace_versiones_item
  on public.workspace_versiones (user_id, kind, id, creado desc);
create index if not exists workspace_versiones_papelera
  on public.workspace_versiones (user_id, creado desc)
  where operacion = 'DELETE' and restaurado is null;

alter table public.workspace_versiones enable row level security;

-- se lee con las mismas reglas que workspace_items (titular, o funcionario con acceso al cliente)
drop policy if exists workspace_versiones_select on public.workspace_versiones;
create policy workspace_versiones_select on public.workspace_versiones
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      user_id = (select public.espacio_id())
      and kind <> 'favorito'
      and (kind <> 'cliente' or public.puede_ver_cliente(id))
      and public.puede_ver_cliente(data ->> 'clienteId')
    )
  );
-- sin políticas de insert/update/delete: desde la API es de solo lectura

revoke all on public.workspace_versiones from anon;
revoke insert, update, delete, truncate on public.workspace_versiones from authenticated;
grant select on public.workspace_versiones to authenticated;

create or replace function public.guardar_version()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if tg_op = 'INSERT' then
    -- vuelve un registro borrado: su baja deja de estar en la papelera
    update public.workspace_versiones v
       set restaurado = now()
     where v.user_id = new.user_id and v.kind = new.kind and v.id = new.id
       and v.operacion = 'DELETE' and v.restaurado is null;
    return new;
  end if;

  if old.kind = 'favorito' then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' then
    if old.data is not distinct from new.data then
      return new;
    end if;
    -- misma sesión de edición: ya está guardado el estado de antes
    if exists (
      select 1 from public.workspace_versiones v
       where v.user_id = old.user_id and v.kind = old.kind and v.id = old.id
         and v.operacion = 'UPDATE'
         and v.autor is not distinct from auth.uid()
         and v.creado > now() - interval '10 minutes'
    ) then
      return new;
    end if;
  end if;

  insert into public.workspace_versiones (user_id, kind, id, data, operacion, autor)
  values (old.user_id, old.kind, old.id, old.data, tg_op, auth.uid());

  return coalesce(new, old);
end
$$;

revoke all on function public.guardar_version() from public, anon, authenticated;

drop trigger if exists workspace_items_version on public.workspace_items;
create trigger workspace_items_version
  after insert or update or delete on public.workspace_items
  for each row execute function public.guardar_version();

-- limpieza: lo que pasó los 7 años (solo la usa el servicio, nunca la app)
create or replace function public.purgar_versiones()
returns integer
language sql
security definer
set search_path to ''
as $$
  with b as (
    delete from public.workspace_versiones where creado < now() - interval '7 years' returning 1
  )
  select count(*)::integer from b
$$;

revoke all on function public.purgar_versiones() from public, anon, authenticated;
grant execute on function public.purgar_versiones() to service_role;

-- aprender_timbrados escribe en el padrón compartido por todas las cuentas: deja de estar
-- abierta a cualquier usuario y la llama solo el backend con la clave de servicio
-- (por eso ya no exige auth.uid(): con la clave de servicio no hay usuario).
create or replace function public.aprender_timbrados(items jsonb)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  n integer;
begin
  if jsonb_typeof(items) <> 'array' then return 0; end if;
  if jsonb_array_length(items) > 20000 then raise exception 'Demasiados timbrados en una sola carga'; end if;

  with crudo as (
    select regexp_replace(coalesce(e->>'timbrado', ''), '\D', '', 'g') as timbrado,
           ltrim(regexp_replace(coalesce(e->>'ruc', ''), '\D', '', 'g'), '0') as ruc,
           nullif(regexp_replace(coalesce(e->>'dv', ''), '\D', '', 'g'), '') as dv,
           left(btrim(coalesce(e->>'nombre', '')), 200) as nombre
      from jsonb_array_elements(items) e
  ),
  pares as (
    select timbrado, ruc,
           (max(dv))::smallint as dv,
           coalesce(max(nullif(nombre, '')), '') as nombre
      from crudo
     where timbrado ~ '^[0-9]{8}$' and timbrado <> '00000000' and ruc ~ '^[0-9]{3,9}$'
       and (dv is null or length(dv) = 1)
     group by timbrado, ruc
  )
  insert into public.timbrados_conocidos as t (timbrado, ruc, dv, nombre)
  select timbrado, ruc, dv, nombre from pares
  on conflict (timbrado, ruc) do update
     set usos = t.usos + 1,
         dv = coalesce(excluded.dv, t.dv),
         nombre = case when excluded.nombre <> '' then excluded.nombre else t.nombre end,
         ultimo = now();

  get diagnostics n = row_count;
  return n;
end
$$;

revoke execute on function public.aprender_timbrados(jsonb) from public, anon, authenticated;
grant execute on function public.aprender_timbrados(jsonb) to service_role;
