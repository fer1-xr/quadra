# Informe: simulación de Quadra con más de 100 clientes

**Fecha:** 2 de diciembre de 2026
**Script:** [`scripts/simulacion-100-clientes.mjs`](../scripts/simulacion-100-clientes.mjs) (se puede volver a correr)

## Resumen

La **lógica contable aguanta bien**. Simulamos 120 contribuyentes con 117.711 comprobantes. El Diario, el Mayor, el Balance RG 49, los cierres, los formularios 120, 500 y 515 y 120 liquidaciones salariales dieron **cero errores y cero asientos descuadrados**.

Lo que **no aguanta** es la forma de cargar y guardar los datos. Cada colección (comprobantes, auditoría, personas…) se trae **entera, de todos los clientes del estudio, en una sola consulta**, y después se copia **entera** al navegador. Con 100 clientes eso se rompe en el **primer mes de uso**.

| # | Falla | Gravedad | Cuándo aparece |
|---|-------|----------|----------------|
| 1 | Solo se ven los primeros 1000 registros: lo más nuevo "desaparece" | 🔴 Crítica | Al pasar 1000 comprobantes en todo el estudio (≈ 1 PyME en un año, o 100 clientes en el primer mes) |
| 2 | Pantalla en blanco y cambios sin guardar al llenarse la copia local (5 MB) | 🔴 Crítica | ≈ 10.000 comprobantes, si se sube el límite de la falla 1 |
| 3 | Dos funcionarios que editan lo mismo se pisan, y lo borrado reaparece | 🟠 Alta | En cuanto el estudio tiene 2 o más usuarios |
| 4 | El navegador se pone lento: cada cambio revisa toda la colección | 🟠 Alta | Desde unos 20.000 registros |
| 5 | La auditoría crece sin límite y se carga entera | 🟠 Alta | Junto con la falla 1 (hay ~1,2 registros de auditoría por comprobante) |
| 6 | Consultas pesadas para los funcionarios con clientes asignados | 🟡 Media | Estudios grandes con funcionarios |
| 7 | Avisos de seguridad de Supabase | 🟡 Media | Ya presentes |
| 8 | Detalles de datos (casos borde) | 🟢 Baja | Raros |

---

## Cómo se simuló

- **Un estudio con 120 contribuyentes**, de enero a noviembre de 2026, con tres perfiles:
  - pequeño IRP: 8 a 25 comprobantes por mes;
  - PyME con IVA e IRE: 50 a 140 por mes;
  - grande: 250 a 450 por mes.
- Cada contribuyente tiene compras, ventas, notas de crédito, recibos, retenciones, asientos manuales, su catastro de proveedores y clientes, y la auditoría que genera cada alta o cambio.
- El tamaño de cada comprobante es parecido al real: unos 500 bytes en la simulación y unos 700 en producción hoy (17 comprobantes reales medidos en Supabase).
- Se ejecutó **el código real** de `frontend/src/services` (contabilidad, balances, formularios, asientos automáticos, liquidación e informes).
- Para la concurrencia se reprodujo el mismo algoritmo de `useCloudCollection.sync` contra una base en memoria.
- **No se escribió nada en la base de producción.** Supabase solo se consultó para leer: conteos y avisos del asesor.

### Volumen generado

| Dato | Cantidad | Tamaño en JSON |
|------|---------:|---------------:|
| Contribuyentes | 120 | — |
| Comprobantes | 117.711 | 59,9 MB |
| Registros de auditoría | 141.963 | 46,2 MB |
| Personas (RUC) | 8.219 | 0,8 MB |

---

## Fallas encontradas

### 1. 🔴 Solo se ven los primeros 1000 registros

**Dónde:** [`useCloudCollection.js`](../frontend/src/services/useCloudCollection.js), la carga inicial.

```js
supabase.from('workspace_items').select('id, data')
  .eq('user_id', userId).eq('kind', kind)
  .order('created_at', { ascending: true })
```

La consulta trae **todos** los comprobantes del estudio, de todos los clientes, sin paginar. En todo el frontend no hay ni un `.range()`. Supabase corta cada respuesta en **1000 filas** (es el «Max rows» por defecto de la API). Como el orden es del más viejo al más nuevo, **lo que se corta es lo último que se cargó**.

**Resultado de la simulación:**
- 116.711 de 117.711 comprobantes (**99,2 %**) no se ven después de recargar.
- Lo último que se ve es del **2 de enero**.
- El estudio supera las 1000 filas en el **primer mes**.

**Qué ve el usuario:** carga una factura, recarga la página y la factura "desapareció". En realidad sigue en la base, pero no aparece en el Diario, el Mayor, los balances ni los formularios. **Los formularios 120 y 500 salen con importes de menos.** Es el riesgo más serio, porque se declara mal sin que nadie se dé cuenta.

Lo mismo les pasa a `auditoria`, `persona` y, más adelante, a `cliente`.

> Para confirmarlo: Supabase Dashboard → Project Settings → API → **Max rows**. Si dice 1000, la falla está activa. Subir ese número **no la arregla**: la convierte en la falla 2.

**Arreglo propuesto:**
- Filtrar por contribuyente en la consulta: `.eq('data->>clienteId', clienteId)`.
- Crear un índice sobre `(user_id, kind, (data->>'clienteId'))`.
- Agregar `ejercicio` al filtro de comprobantes.
- Paginar con `.range()` para los clientes que pasen 1000 comprobantes en un año.

### 2. 🔴 Pantalla en blanco al llenarse la copia local

**Dónde:** `useCloudCollection.js`, en el efecto de guardado.

```js
if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(items))   // ← lanza QuotaExceededError
if (!ctx.current.online) return
timer.current = setTimeout(...sync...)                                   // ← nunca llega
```

El navegador da unos **5 MB** de `localStorage` por sitio, sumando todas las claves. La copia local de comprobantes más auditoría pasa ese límite en el **primer mes** de la simulación.

Cuando pasa, ocurren tres cosas:
1. `setItem` lanza un error dentro de un `useEffect`.
2. **No hay ningún ErrorBoundary en la app.** Busqué `ErrorBoundary` y `componentDidCatch` y no hay resultados, así que React desmonta todo y queda la **pantalla en blanco**.
3. El error salta **antes** de programar la sincronización, así que **el cambio tampoco se guarda en la nube**.

Hoy la falla 1 la tapa, porque con solo 1000 filas la copia ocupa ~0,5 MB. Si se sube «Max rows» sin cambiar la forma de cargar, aparece esta.

**Arreglo propuesto:**
- Envolver `setItem` en `try/catch` y no guardar copia local de las colecciones grandes (comprobantes, auditoría), o pasar a IndexedDB.
- Agregar un ErrorBoundary en `App.jsx`.

### 3. 🟠 Dos funcionarios se pisan los cambios

**Dónde:** `useCloudCollection.sync`. Cada registro se guarda **entero** (`upsert` del JSON completo), sin comparar versiones.

Esto se reprodujo:

| Paso | Ana | Beto | Resultado en la base |
|------|-----|------|----------------------|
| 1 | Abre la factura F1 | Abre la factura F1 | — |
| 2 | Cambia el monto a 1.650.000 | — | Monto 1.650.000 |
| 3 | — | Cambia la cuenta a 5.3.01.01 | **Monto vuelve a 1.100.000**, cuenta 5.3.01.01 |

**El cambio de Ana se perdió sin aviso.** Además:
- Ana borra la factura F2.
- Beto, sin recargar, le agrega una observación.
- **F2 vuelve a aparecer en la base.**

Tampoco hay actualización en tiempo real: cada funcionario ve los datos de cuando abrió la hoja. El plan de usuarios del estudio (commit `b6df0d1`) hace que este caso pase todos los días.

**Arreglo propuesto:**
- Guardar `updated_at` al leer y actualizar con la condición `.eq('updated_at', leido)`. Si no se actualiza ninguna fila, avisar «otro usuario modificó este registro».
- Para los borrados, marcar `eliminado: true` en lugar de borrar la fila.
- Más adelante, Supabase Realtime sobre `workspace_items`.

### 4. 🟠 Lentitud en el navegador

Tiempos medidos en Node. En una PC de oficina pueden ser de 2 a 3 veces mayores.

| Operación | Con 117.711 comprobantes |
|-----------|-------------------------:|
| `sync`: `JSON.stringify` de **toda** la colección por **cada** cambio | **555 ms** |
| Leer la copia local al entrar (`JSON.parse`) | **923 ms** |
| Filtrar los comprobantes del contribuyente en cada render | 7 ms |
| Diario, Mayor, RG 49, cierre y formularios del contribuyente más grande (3.992 docs) | 314 ms |

Cada vez que se guarda una factura, la app se congela más de medio segundo. La carga en serie («guardar y seguir») se vuelve muy lenta. El arreglo de la falla 1, que es cargar solo el contribuyente activo, lo resuelve casi todo.

### 5. 🟠 La auditoría crece sin límite

Cada alta o cambio agrega una fila `auditoria`, y la hoja contable carga **todas las del estudio**: 141.963 en la simulación, más que los comprobantes. Hace falta cargarla solo al abrir la hoja de Auditoría, filtrada por contribuyente, con paginación.

### 6. 🟡 Consultas pesadas para funcionarios con clientes asignados

La política RLS de `workspace_items` llama a `puede_ver_cliente(data->>'clienteId')` **por cada fila**. Por depender de la fila, no se puede envolver en `(select …)`. Con decenas de miles de filas por estudio y el `statement_timeout` de **8 s** del rol `authenticated`, una consulta sin filtro de cliente puede dar *timeout* a los funcionarios. Filtrar por cliente en la consulta (falla 1) reduce las filas que se evalúan.

Si **110 cuentas** abren Quadra a la vez, cada una hace unos **16 pedidos** al entrar: sesión, `espacio_id` y una consulta por colección. Son unos **1.760 pedidos** juntos. El plan de Supabase los soporta, pero solo si cada consulta trae pocas filas.

### 7. 🟡 Avisos de seguridad de Supabase (asesor)

- **Protección de contraseñas filtradas desactivada.** Se activa en Auth → Password security. [Ver guía](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- **Funciones `SECURITY DEFINER` que cualquier usuario puede ejecutar por RPC:** `aprender_timbrados`, `buscar_timbrado`, `espacio_id`, `mi_estudio`, `puede_ver_cliente`. Las tres últimas son necesarias y devuelven solo datos del propio usuario. Conviene revisar que `aprender_timbrados` valide lo que recibe, porque cualquier cuenta puede escribir en el padrón compartido de timbrados. [Ver guía](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
- Hay tablas con RLS activado y sin políticas (`login_attempts`, `timbrados_conocidos`, `users`). Es intencional, porque quedan cerradas: solo es un aviso informativo.
- Hay un índice sin usar: `idx_login_attempts_email_time`.

### 8. 🟢 Casos borde de datos

La pantalla de comprobantes ya evita la mayoría, porque `MontoInput` acepta solo dígitos y los asientos manuales no se guardan si no cuadran. Igual pueden entrar por importación o por datos viejos:

| Caso | Qué pasa |
|------|----------|
| Asiento manual descuadrado (importado) | Entra al Diario descuadrado, sin aviso |
| Fecha vacía o en formato `dd/mm/aaaa` | El comprobante **no aparece** en ningún libro del año, sin aviso |
| Importe guardado como texto `"1.100.000"` | Cuenta como 0 y deja una línea vacía en el Diario |
| Tipo de comprobante desconocido | Se ignora en silencio |
| Asiento a una cuenta que no está en el plan | Se acepta. RG 49 lo manda a «otras» |
| Imputaciones que no suman el neto | Todo va a la cuenta principal, sin aviso |
| Moneda extranjera cargada a mano | `MontoInput` no acepta decimales: USD 12,50 se guarda como 1250 (**a confirmar en pantalla**). La importación por XML ya lo resuelve |

Conviene sumar una hoja de «Control de datos» que liste estos comprobantes por contribuyente.

---

## Lo que salió bien

- **Partida doble:** 120 de 120 contribuyentes con Diario, Mayor, Balance RG 49 (Activo = Pasivo + PN) y propuesta de cierre/reapertura cuadrados.
- **Formularios:** el 120 (11 meses de cada contribuyente con IVA), el 500 y el 515 no dieron valores `NaN` ni infinitos.
- **Liquidaciones:** 120 casos al azar, con salario 0 o vacío, antigüedades de 0 a 31 años y todas las modalidades, sin errores ni `NaN`.
- **Velocidad del cálculo contable:** 5,6 s para los 120 contribuyentes en total. Para el contribuyente activo es siempre menos de 0,35 s.

## Orden sugerido de arreglos

1. **Cargar por contribuyente** en `useCloudCollection` / `ContableProvider`, con índice y paginación. Arregla las fallas 1, 4, 5 y 6.
2. **`try/catch` en `localStorage` + ErrorBoundary.** Arregla la falla 2. Es un cambio chico y se puede hacer ya.
3. **Control de versión al guardar** (`updated_at`). Arregla la falla 3.
4. Activar la protección de contraseñas filtradas y revisar `aprender_timbrados`.
5. Hoja de «Control de datos» para los casos borde.

## Estado (2 de diciembre de 2026)

- **Fallas 1, 4 y 5 — arregladas en el código, falta aplicar el índice.**
  - `useCloudCollection` acepta `{ clienteId }` y pagina de a 1000 filas con `.range()`.
  - `ContableProvider` trae comprobantes, auditoría, cuentas, activos, timbrados, dependientes y formularios **solo del contribuyente activo**.
  - Lo que se aprende de los demás clientes (quién emite cada timbrado, qué RUC ya se usaron) sale de un resumen liviano, `services/resumenEstudio.js`, que trae solo esos campos. El gráfico del tablero no lo pide.
  - Personas y clientes se siguen trayendo enteros, pero ahora paginados.
  - **Pendiente:** aplicar `supabase/migrations/20261202100000_workspace_items_por_cliente.sql` en el SQL Editor.
- **Falla 2 — arreglada.**
  - La copia local se guarda con `try/catch` y no se guarda si pasa de 1 MB.
  - Al entrar se borra la copia vieja que tenía toda la colección.
  - Hay un `ErrorBoundary` en toda la app y otro en cada hoja contable.
- Fallas 3, 6, 7 y 8: pendientes.
