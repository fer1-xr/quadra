-- Quadra · Permisos por acción de los usuarios del estudio
-- El titular elige qué puede hacer cada funcionario con los datos del estudio:
--   cargar   → agregar registros nuevos (comprobantes, asientos, tareas, notas…)
--   editar   → modificar registros existentes
--   borrar   → eliminar registros (y entradas del historial)
--   clientes → dar de alta, modificar y eliminar clientes del estudio
-- permisos null o una clave ausente = permitido (así quedan los usuarios creados antes).
-- Ver ver/consultar no se restringe acá: eso lo deciden los clientes asignados y el
-- acceso al sistema contable. Los favoritos son personales y no se limitan.
-- Ejecutar una vez en Supabase → SQL Editor.

alter table public.estudio_miembros add column if not exists permisos jsonb;

-- ¿el usuario actual puede hacer esta acción? El titular (sin fila de miembro) puede todo.
create or replace function public.puede(accion text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select coalesce((m.permisos ->> accion)::boolean, true)
       from public.estudio_miembros m
      where m.user_id = auth.uid()),
    true
  )
$$;

-- ¿ya existe el registro? Un upsert sobre uno existente es una edición, no una carga.
create or replace function public.item_existe(dueno uuid, k text, item text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_items w
     where w.user_id = dueno and w.kind = k and w.id = item
  )
$$;

revoke all on function public.puede(text) from public, anon;
revoke all on function public.item_existe(uuid, text, text) from public, anon;
grant execute on function public.puede(text) to authenticated;
grant execute on function public.item_existe(uuid, text, text) to authenticated;

-- ---------- workspace_items ----------
drop policy if exists "workspace_items_insert" on public.workspace_items;
drop policy if exists "workspace_items_update" on public.workspace_items;
drop policy if exists "workspace_items_delete" on public.workspace_items;

create policy "workspace_items_insert" on public.workspace_items
  for insert to authenticated with check (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')
        and (public.item_existe(user_id, kind, id)
             or public.puede(case when kind = 'cliente' then 'clientes' else 'cargar' end))));

create policy "workspace_items_update" on public.workspace_items
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or (user_id = (select public.espacio_id()) and kind <> 'favorito'
        and (kind <> 'cliente' or public.puede_ver_cliente(id))
        and public.puede_ver_cliente(data ->> 'clienteId')
        and public.puede(case when kind = 'cliente' then 'clientes' else 'editar' end)))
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
        and public.puede_ver_cliente(data ->> 'clienteId')
        and public.puede(case when kind = 'cliente' then 'clientes' else 'borrar' end)));

-- ---------- historial_trabajo: borrar entradas requiere el permiso de borrar ----------
drop policy if exists "historial_delete" on public.historial_trabajo;
create policy "historial_delete" on public.historial_trabajo
  for delete to authenticated
  using (user_id = (select auth.uid())
         or (user_id = (select public.espacio_id()) and public.puede_ver_cliente(cliente_id)
             and public.puede('borrar')));

-- ---------- mi_estudio: incluye los permisos para que la app los muestre ----------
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
    'permisos',        m.permisos,
    'activo',          m.activo,
    'vigente',         m.activo and public.plan_con_equipo(o.raw_user_meta_data ->> 'plan')
  )
  from public.estudio_miembros m
  join auth.users o on o.id = m.owner_id
  where m.user_id = auth.uid()
$$;
