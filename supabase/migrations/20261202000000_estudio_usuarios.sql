-- Quadra · usuarios del estudio
-- Desde el plan Contador Independiente, el titular de la cuenta es administrador
-- de su estudio y puede crear usuarios para sus funcionarios. Los funcionarios
-- trabajan sobre los datos del estudio (clientes, contabilidad, historial),
-- guardados con el user_id del titular.
--
--   estudio_miembros → un funcionario por fila; lo crea, modifica y elimina la
--                      función estudio-usuarios (service role), nunca la app.
--   espacio_id()     → de quién son los datos que ve el usuario: el titular de su
--                      estudio si es funcionario activo de un plan con equipo; si no, él mismo.
--   puede_ver_cliente(id) → false si el funcionario tiene clientes asignados y ese no está.
--
-- Los favoritos quedan personales de cada usuario.
-- Las conciliaciones del backend y las cotizaciones siguen siendo de cada usuario.
-- Ejecutar una vez en Supabase → SQL Editor.

-- ---------- tabla ----------
create table if not exists public.estudio_miembros (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  owner_id   uuid        not null references auth.users (id) on delete cascade,
  nombre     text        not null,
  email      text        not null,
  cargo      text,
  clientes   text[],                         -- null = todos los clientes del estudio
  contable   boolean     not null default true, -- acceso al sistema contable (si el plan lo incluye)
  activo     boolean     not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint estudio_miembros_no_propio check (user_id <> owner_id)
);

create index if not exists estudio_miembros_owner_idx on public.estudio_miembros (owner_id, created_at);

drop trigger if exists estudio_miembros_touch on public.estudio_miembros;
create trigger estudio_miembros_touch
  before update on public.estudio_miembros
  for each row execute function public.workspace_items_touch();

alter table public.estudio_miembros enable row level security;

-- el titular ve a sus funcionarios; cada funcionario ve su propia fila
drop policy if exists "estudio_miembros_select" on public.estudio_miembros;
create policy "estudio_miembros_select" on public.estudio_miembros
  for select to authenticated
  using (owner_id = (select auth.uid()) or user_id = (select auth.uid()));

revoke all on public.estudio_miembros from anon, authenticated;
grant select on public.estudio_miembros to authenticated;

-- ---------- planes con equipo ----------
create or replace function public.plan_con_equipo(plan text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(plan, 'auxiliar') in ('independiente', 'profesional', 'estudio', 'senior')
$$;

-- ---------- espacio de trabajo ----------
create or replace function public.espacio_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.owner_id
       from public.estudio_miembros m
       join auth.users o on o.id = m.owner_id
      where m.user_id = auth.uid()
        and m.activo
        and public.plan_con_equipo(o.raw_user_meta_data ->> 'plan')),
    auth.uid()
  )
$$;

create or replace function public.puede_ver_cliente(cliente_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select cliente_id is null or coalesce(
    (select m.clientes is null or cliente_id = any (m.clientes)
       from public.estudio_miembros m
      where m.user_id = auth.uid()),
    true
  )
$$;

revoke all on function public.espacio_id() from public, anon;
revoke all on function public.puede_ver_cliente(text) from public, anon;
grant execute on function public.espacio_id() to authenticated;
grant execute on function public.puede_ver_cliente(text) to authenticated;

-- Datos del estudio al que pertenece el usuario (para la app)
create or replace function public.mi_estudio()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner_id',        m.owner_id,
    'owner_nombre',    coalesce(o.raw_user_meta_data ->> 'name', split_part(o.email, '@', 1)),
    'estudio_nombre',  coalesce(nullif(o.raw_user_meta_data ->> 'estudio_nombre', ''),
                                o.raw_user_meta_data ->> 'name', split_part(o.email, '@', 1)),
    'plan',            coalesce(o.raw_user_meta_data ->> 'plan', 'auxiliar'),
    'cargo',           m.cargo,
    'clientes',        to_jsonb(m.clientes),
    'contable',        m.contable,
    'activo',          m.activo,
    'vigente',         m.activo and public.plan_con_equipo(o.raw_user_meta_data ->> 'plan')
  )
  from public.estudio_miembros m
  join auth.users o on o.id = m.owner_id
  where m.user_id = auth.uid()
$$;

revoke all on function public.mi_estudio() from public, anon;
grant execute on function public.mi_estudio() to authenticated;

-- ---------- workspace_items ----------
alter table public.workspace_items alter column user_id set default public.espacio_id();

drop policy if exists "workspace_items_select_own" on public.workspace_items;
drop policy if exists "workspace_items_insert_own" on public.workspace_items;
drop policy if exists "workspace_items_update_own" on public.workspace_items;
drop policy if exists "workspace_items_delete_own" on public.workspace_items;
drop policy if exists "workspace_items_select" on public.workspace_items;
drop policy if exists "workspace_items_insert" on public.workspace_items;
drop policy if exists "workspace_items_update" on public.workspace_items;
drop policy if exists "workspace_items_delete" on public.workspace_items;

-- lo propio, o lo del estudio (menos favoritos y clientes no asignados).
-- (select ...) hace que auth.uid() y espacio_id() se evalúen una vez por consulta.
create policy "workspace_items_select" on public.workspace_items
  for select to authenticated using (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')));
create policy "workspace_items_insert" on public.workspace_items
  for insert to authenticated with check (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')));
create policy "workspace_items_update" on public.workspace_items
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')))
  with check (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')));
create policy "workspace_items_delete" on public.workspace_items
  for delete to authenticated using (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')));

-- ---------- historial_trabajo ----------
alter table public.historial_trabajo alter column user_id set default public.espacio_id();

drop policy if exists "historial_select_own" on public.historial_trabajo;
drop policy if exists "historial_insert_own" on public.historial_trabajo;
drop policy if exists "historial_update_own" on public.historial_trabajo;
drop policy if exists "historial_delete_own" on public.historial_trabajo;
drop policy if exists "historial_select" on public.historial_trabajo;
drop policy if exists "historial_insert" on public.historial_trabajo;
drop policy if exists "historial_update" on public.historial_trabajo;
drop policy if exists "historial_delete" on public.historial_trabajo;

create policy "historial_select" on public.historial_trabajo
  for select to authenticated
  using (user_id = (select auth.uid()) or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)));
create policy "historial_insert" on public.historial_trabajo
  for insert to authenticated
  with check (user_id = (select auth.uid()) or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)));
create policy "historial_update" on public.historial_trabajo
  for update to authenticated
  using (user_id = (select auth.uid()) or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)))
  with check (user_id = (select auth.uid()) or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)));
create policy "historial_delete" on public.historial_trabajo
  for delete to authenticated
  using (user_id = (select auth.uid()) or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)));
