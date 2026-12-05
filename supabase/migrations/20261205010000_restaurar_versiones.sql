-- Restaurar desde la papelera o volver a una versión anterior.
-- Corre con los permisos de quien la llama (security invoker): solo ve las versiones que
-- RLS le deja ver y solo escribe en workspace_items lo que sus permisos le dejan escribir.
-- Antes de pisar un registro avisa al trigger (quadra.forzar_version) para que guarde el
-- estado actual aunque haya una versión de hace menos de 10 minutos: restaurar nunca pierde nada.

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
    -- misma sesión de edición: ya está guardado el estado de antes (salvo al restaurar)
    if coalesce(current_setting('quadra.forzar_version', true), '') <> '1' and exists (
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

create or replace function public.restaurar_versiones(vids bigint[])
returns integer
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v record;
  n integer := 0;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if coalesce(array_length(vids, 1), 0) > 1000 then raise exception 'Demasiados registros en una sola restauración'; end if;
  perform set_config('quadra.forzar_version', '1', true);

  for v in
    select w.user_id, w.kind, w.id, w.data
      from public.workspace_versiones w
     where w.vid = any (vids)
     order by w.vid
  loop
    insert into public.workspace_items (user_id, kind, id, data)
    values (v.user_id, v.kind, v.id, v.data)
    on conflict (user_id, kind, id) do update set data = excluded.data;
    n := n + 1;
  end loop;

  perform set_config('quadra.forzar_version', '', true);
  return n;
end
$$;

revoke all on function public.restaurar_versiones(bigint[]) from public, anon;
grant execute on function public.restaurar_versiones(bigint[]) to authenticated;
