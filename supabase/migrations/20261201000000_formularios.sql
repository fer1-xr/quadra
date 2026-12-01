-- Quadra · datos manuales de los formularios de la DNIT
-- Nuevo tipo de registro en workspace_items:
--   'formulario' → casillas que Quadra no puede deducir (saldo anterior, anticipos, pérdidas…),
--                  un registro por contribuyente, formulario y período
--                  (data->>'clienteId', data->>'formulario', data->>'periodo', data->'casillas')
-- Ejecutar una vez en Supabase → SQL Editor.

alter table public.workspace_items
  drop constraint if exists workspace_items_kind_check;

alter table public.workspace_items
  add constraint workspace_items_kind_check
  check (kind in (
    'cliente', 'tarea', 'meta', 'recordatorio', 'nota', 'favorito',
    'comprobante', 'cuenta', 'persona', 'activo', 'timbrado',
    'auditoria', 'conciliacion', 'formulario'
  ));
