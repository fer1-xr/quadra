-- Quadra · lectura por contribuyente
-- La app trae los registros contables (comprobantes, auditoría, cuentas, activos,
-- timbrados, dependientes, formularios) solo del contribuyente activo:
--   where user_id = … and kind = … and data->>'clienteId' = … order by created_at, id
-- Este índice evita recorrer todo el estudio en cada consulta.
-- Ejecutar una vez en Supabase → SQL Editor.

create index if not exists workspace_items_cliente_idx
  on public.workspace_items (user_id, kind, (data ->> 'clienteId'), created_at, id);
