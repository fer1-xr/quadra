-- Quadra · dependientes de los contribuyentes de IRP
-- Nuevo tipo de registro en workspace_items:
--   'dependiente' → familiar a cargo (data->>'clienteId', data->>'ci', data->>'nombre', data->>'parentesco')
-- Ejecutar una vez en Supabase → SQL Editor.

alter table public.workspace_items
  drop constraint if exists workspace_items_kind_check;

alter table public.workspace_items
  add constraint workspace_items_kind_check
  check (kind in (
    'cliente', 'tarea', 'meta', 'recordatorio', 'nota', 'favorito',
    'comprobante', 'cuenta', 'persona', 'activo', 'timbrado',
    'auditoria', 'conciliacion', 'formulario', 'dependiente'
  ));
