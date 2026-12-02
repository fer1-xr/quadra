-- Quadra · Foto de perfil de los usuarios del estudio
-- El titular sube la foto de un funcionario a su propia carpeta del bucket
-- "avatars" (<owner_id>/equipo-....jpg) y la Edge Function estudio-usuarios
-- guarda la URL en esta columna y en user_metadata.avatar_url del funcionario.
-- Si el funcionario cambia su foto desde Mi Cuenta, sincronizar_mi_foto()
-- actualiza su fila para que el titular la vea en la lista del equipo.
-- Ejecutar una vez en Supabase → SQL Editor.

alter table public.estudio_miembros add column if not exists avatar_url text;

create or replace function public.sincronizar_mi_foto(url text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.estudio_miembros
     set avatar_url = nullif(url, '')
   where user_id = auth.uid()
$$;

revoke all on function public.sincronizar_mi_foto(text) from public, anon;
grant execute on function public.sincronizar_mi_foto(text) to authenticated;
