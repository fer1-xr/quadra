-- Quadra · rúbricas de los libros contables
-- Nuevo tipo de registro en workspace_items:
--   'rubrica' → un tomo rubricado de un libro (Diario, Mayor, Inventario, Compras, Ventas,
--               Ingresos y Egresos): rango de folios, imagen de la rúbrica (data URL)
--               y las emisiones que ya usaron folios
--               (data->>'clienteId', data->>'libro', data->>'tomo', data->'emisiones')
-- Ejecutar una vez en Supabase → SQL Editor.

alter table public.workspace_items
  drop constraint if exists workspace_items_kind_check;

alter table public.workspace_items
  add constraint workspace_items_kind_check
  check (kind in (
    'cliente', 'tarea', 'meta', 'recordatorio', 'nota', 'favorito',
    'comprobante', 'cuenta', 'persona', 'activo', 'timbrado',
    'auditoria', 'conciliacion', 'formulario', 'dependiente', 'rubrica'
  ));
