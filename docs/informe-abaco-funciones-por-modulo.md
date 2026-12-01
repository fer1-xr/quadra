# Anexo: funciones de cada módulo de Ábaco (verificadas)

Fecha: 2026-12-01
Contribuyente de prueba: A & Z SRL (RUC 80049363-0), ejercicio 2026, configuración IRE-GENERAL/IRACIS.
Modo: solo lectura. No se guardó, editó, importó ni exportó ningún dato. Las pantallas se abrieron con navegación y capturas.

Nota: al abrir la app directamente por URL se pierde la empresa seleccionada. Las pantallas se abrieron con el hash de la app (`#!/…`).

Notas sobre Quadra: las comparaciones usan el código del repo (`frontend/src/components/contable/`). Donde no lo verifiqué, lo indico como "verificar".

---

## Catastros (datos base)

| Opción | Qué hace (verificado) |
|---|---|
| **Cotizaciones** ✔ | Tabla de tipos de cambio por año y mes, por moneda (dólar, real, etc.), con promedio de compra y de venta. Filtro, paginación (143 registros) y botones Nuevo, Modificar, Eliminar. |
| **Revalúo y Depreciación → Bienes hasta 2019** ✔ | Lista de bienes del activo fijo con Descripción, Grupo, Cantidad y Costo total. Vacía en este contribuyente. |
| **Revalúo y Depreciación → Bienes 2020 en adelante** ✔ | 46 bienes con Descripción, Grupo, Cantidad y Costo total. Los grupos se asignan a cada bien. |
| **Revalúo y Depreciación → Coeficientes de revalúo** ✔ | Coeficientes por año (2005 a 2026), con columnas de coeficiente de diciembre y de junio. 29 registros. |
| **Revalúo y Depreciación → Grupos hasta 2019** ✔ | 42 grupos de bienes con Descripción y Cuenta contable asociada. |
| **Revalúo y Depreciación → Grupos 2020 en adelante** ✔ | 45 grupos con Descripción, Cuenta contable y una columna "Valor R" (porcentaje, valores 0, 10 y 20). Verificar qué significa exactamente "Valor R". |
| **Revalúo y Depreciación → Cuadro de revalúo y depreciación** ✔ | Cuadro por ejercicio (2022 a 2025) con Formulario (500), Orden, Fecha inicial y final, VPN inicial, Valor revaluado, Depreciación y VPN final. Botones **Descargar RG 49/14**, **Descargar RG 94/16** y **Descargar RG 77/20**. |
| **Personas** ✔ | Directorio de personas y empresas de todo el país: 179.542 registros. Columnas Tipo de documento, Nº, Razón social, Teléfono y Ciudad. Es un padrón compartido, no solo de este contribuyente. |
| **Plan de cuentas** ✔ | 363 cuentas en jerarquía (código, descripción). Cada cuenta tiene tipo **Mayorizador** o **Imputable**. El plan viene con la estructura de la RG 49/14. |
| **Configuraciones → Timbrados** ✔ | Timbrados por tipo de documento (factura, nota de crédito), con P.E. (punto de expedición), vencimiento, inicial y final. Botones Nuevo, Modificar y Eliminar. |
| **Configuraciones → Talonarios de recibo** ✔ | Numeración de talonarios de recibo. Sin registros en este contribuyente. |

## Movimientos (carga de documentos)

| Opción | Qué hace (verificado) |
|---|---|
| **Asientos manuales** ✔ | Asientos contables manuales con filtro de período (año y mes). Columnas Fecha, Concepto y Total. Botones Nuevo, Modificar, Eliminar, Imprimir e **Importar**. |
| **Libros → Libro compra** ✔ | Facturas recibidas con filtro de período. Columnas Factura, Timbrado, Tipo, Fecha, RUC, Proveedor, C.V., Moneda, Total y CDC. Botones: **Importar Ábaco Facturación**, **Importar Marangatu**, **Importar** y **Nuevo documento marginal**. |
| **Libros → Libro venta** ✔ | Igual que compra, para facturas emitidas. Columnas Factura, Timbrado, Tipo, Fecha, RUC, Cliente, C.V., Moneda y Total. Mismos botones de importación. |
| **Notas de crédito → Compra** ✔ | Notas de crédito recibidas, con período. Columnas Número, Timbrado, Tipo, Fecha, RUC, Proveedor, Moneda y Total. Botones Importar Ábaco Facturación e Importar. |
| **Notas de crédito → Venta** ✔ | Igual que compra, para notas emitidas. |
| **Notas de débito → Compra** ✔ | Notas de débito recibidas, con período. Columnas Número, Timbrado, Tipo, Fecha, RUC, Cliente, C.V., Moneda y Total. |
| **Notas de débito → Venta** ✔ | Igual que compra, para notas emitidas. |
| **Recibos → De cobro** ✔ | Recibos de cobro emitidos. Columnas Número, Fecha, Cliente, Moneda y Total. Botones Importar Ábaco Facturación e Importar. |
| **Recibos → De pago** ✔ | Recibos de pago recibidos. Mismas columnas. |
| **Retenciones IVA → Emitidas** ✔ | Retenciones de IVA practicadas. Columnas Número, Fecha, Cliente, Moneda y Total. |
| **Retenciones IVA → Sufridas** ✔ | Retenciones de IVA que le practicaron. Mismas columnas. |

## Informes

| Opción | Qué hace (verificado) |
|---|---|
| **Balance General → Comparativo** ✔ | Parámetros: fecha inicial y final, opción de comparar con otro período, sucursal, tipo de documento y nivel. Botón Imprimir. |
| **Balance General → Resolución 173/04** ✔ | Parámetros: fechas, comparativo, formulario, número de orden, sucursal y actividad. Botón Exportar XLS. |
| **Balance General → Resolución 49/14** ✔ | Parámetros: fechas, formulario, número de orden, sucursal, actividad, nivel, ocultar saldo cero y decimales. Botón Exportar XLS. |
| **Balance General → Sumas y saldos** ✔ | Parámetros: fechas, sucursal, tipo de documento, actividad y paginación. Botones Imprimir y Exportar XLS. |
| **Balance General → 49/14 a 5 años** ✔ | Hasta 5 períodos con sus fechas, formulario, número de orden, sucursal, actividad, nivel y ocultar saldo cero. Botón Exportar XLS. |
| **Contribuyentes** ✔ | Cartera de contribuyentes con filtros de grupo, estado y orden (RUC). Botones Imprimir y Exportar XLS. |
| **Documentos → a cobrar** ✔ | Saldos de clientes a una fecha, con filtro por cliente y cuenta. Resumido o detallado, con agrupación por cliente. Botones Imprimir y Exportar XLS. |
| **Documentos → a pagar** ✔ | Igual que a cobrar, para proveedores. |
| **Hoja rubricada** ✔ | Genera hojas de libro para rubricar. Diseño vertical u horizontal, posición de la numeración, rango de numeración, tipo de libro y **rúbrica digital** (se sube un archivo de firma). Botón Imprimir. |
| **Libros → Anexo exportador** ✔ | Parámetros: fechas, proveedor, sucursal, condición de pago y tipo de documento. Botones Imprimir y Exportar XLS. |
| **Libros → Libro compra** ✔ | Parámetros: fechas, proveedor, sucursal, tipo de documento, clasificación (actividad, excepciones, tipo de operación, condición de pago, tipo de comprobante), orden, moneda (fiscal u origen). Pestaña **Hoja rubricada**. Botones Imprimir y Exportar XLS. |
| **Libros → Libro diario** ✔ | Parámetros: fechas, cliente, sucursal, tipo de documento, actividad, agrupación (asiento) y número de asiento inicial. Opción para incluir documentos marginales. Pestaña Hoja rubricada. Botones Imprimir y Exportar XLS. |
| **Libros → Libro mayor** ✔ | Parámetros: fechas, cliente, sucursal, tipo de documento, cuenta mayorizadora y cuenta, actividad y tipo (detallado). Opción para incluir asientos de cierre. Pestaña Hoja rubricada. Botones Imprimir y Exportar XLS. |
| **Libros → Libro venta** ✔ | Igual que libro compra, para ventas. Clasificación por actividad, excepciones, tipo de operación, condición de venta y tipo de comprobante. Pestaña Hoja rubricada. |
| **Libros → Libro inventario** ✔ | Parámetros: período/año, sucursal, actividad, nivel y detalle (resumido o detallado). Botón Exportar XLS. |
| **Personas** ✔ | Búsqueda por ciudad, orden por RUC. Botones Imprimir y Exportar XLS. |
| **Plan de cuentas** ✔ | Parámetros: actividad, resolución (49/14), cuenta inicial y final. Botones Imprimir y Exportar XLS. |
| **Retenciones** ✔ | Parámetros: fechas, proveedores, sucursal, tipo (retenciones sufridas o emitidas), actividad, orden y resumido o detallado. Botones Imprimir y Exportar XLS. |
| **Bienes del activo fijo** ✔ | Parámetros: fechas de compra, grupo de bienes, actividad y paginación. Botones Imprimir y Exportar XLS. |
| **Recibos → De cobro** ✔ | Parámetros: fechas, cliente, moneda, orden, sucursal, actividad, resumido o detallado, y "solo con otras facturas". Botones Imprimir y Exportar XLS. |
| **Recibos → De pago** ✔ | Igual que de cobro, para pagos. |
| **Timbrados → Vencimientos** ✔ | Timbrados que vencen en un rango de fechas (por defecto, el mes actual), ordenados por vencimiento. Botones Imprimir y Exportar XLS. |
| **Timbrados → Cotejar documentos utilizados** ✔ | Parámetros: timbrado o talonario, número inicial y final. Sirve para cotejar los números usados contra el rango autorizado. |
| **Movimientos por usuarios** ✔ | Parámetros: fechas, cliente, usuario, tipo de documento y número de factura. Botones Imprimir y Exportar XLS. |
| **Auditoría de movimientos** ✔ | Registro de altas, modificaciones y bajas de documentos, con Tipo, Movimiento, Timbrado, Número, Estado (CREADO o MODIFICADO), Usuario y Fecha y hora. Filtros por fecha, tipo, estado y usuario. Paginado (2.185 páginas). Botón Exportar CSV. |
| **Informe RG 55/2020 → Compra/Venta IRE-IRP** ✔ | Parámetros: fechas, sucursal y actividad. Botón Exportar XLS. |
| **Informes auxiliares → Documentos con diferencias** ✔ | Parámetros: fechas, cliente o proveedor, tipo de diferencia, tipo de documento, actividad, condición de pago, sucursal y moneda. Botones Imprimir y Exportar XLS. |
| **Informes auxiliares → Comprobantes registrados** ✔ | Parámetros: fechas, sucursal, actividad y moneda (origen). Botones Imprimir y Exportar XLS. |

## Importar-Exportar

| Opción | Qué hace (verificado) |
|---|---|
| **Importar Tesakã → Retenciones emitidas** ✔ | Sube un archivo (.zip, .csv o .xlsx) con el período y el botón Importar datos. Barra de progreso. Botón Reiniciar proceso. |
| **Importar Tesakã → Retenciones sufridas** ✔ | Igual que emitidas, para retenciones sufridas. |
| **Exportar a Hechauka (versión 3.x)** ✔ | Pide el período (mm/aaaa) y genera el archivo de Hechauka. |
| **Exportar a Marangatu (RG 90/2021)** ✔ | Pide fechas y elige qué incluir: ventas, compras, otros ingresos, otros egresos, recibos de cobro y recibos de pago. Opción para incluir documentos con exentas. Genera el archivo. |
| **Importar CDCs** ✔ | Lista de importaciones de CDC (código de documento electrónico) con Fecha, Usuario, Archivo, Estado, total de CDC, procesados, no encontrados, errores, avisos y porcentaje. Botones Nuevo, Eliminar y Visualizar. Hay 5 importaciones en el historial. |
| **Importar CDCs (documentos marginales)** ✔ | Igual que Importar CDCs, para documentos marginales. Sin registros. |
| **Ábaco Facturación → Ventas / Compras / Notas de crédito / Recibos** ✔ | **No disponible para este contribuyente.** La app muestra "Ábaco Facturación aún no está habilitado: la empresa asociada no es cliente de Ábaco Gestión". Para usarlo hay que tener contratado el módulo de facturación. |

## Formularios

| Opción | Qué hace (verificado) |
|---|---|
| **Formulario 120 v3** ✔ | Período (mm/aaaa) y botón Exportar XLS. |
| **Formulario 120 v4** ✔ | Igual que la v3, versión 4. |
| **Formulario 145** ✔ | Fechas inicial y final, y selector de formulario 120 (versión 4). Botón Exportar XLS. |
| **Formulario 126** ✔ | Fechas inicial y final. Botón Exportar XLS. |

## Barra superior

- **Cambiar contribuyente:** vuelve a la lista de empresas.
- **Usuario:** perfil, mi cuenta, programa de participación, compartir pantalla (TeamViewer), datos técnicos, actualizar caché.
- **Chat en línea y encuesta NPS:** soporte y satisfacción dentro de la app.

---

## Comparación con Quadra (según lo verificado)

> **Corregido:** esta tabla tiene errores. Quadra no exporta a Hechauka ni a Marangatu, y no tiene importador de Tesakã. La versión revisada está en [quadra-verificado-vs-abaco.md](quadra-verificado-vs-abaco.md), y vale esa.

| Función de Ábaco | En Quadra | Comentario |
|---|---|---|
| Libro compra y venta, con filtro por período | Sí | Paridad. Verificar columnas y filtros. |
| Notas de crédito y de débito, compra y venta, cada una con su libro | Parcial | Quadra tiene notas de crédito. No hay módulo de notas de débito (el clasificador de documentos solo reconoce el texto). |
| Recibos de cobro y de pago | Sí | Paridad. |
| Retenciones IVA emitidas y sufridas | Sí | Paridad. |
| Importar Tesakã (retenciones) | No (verificar) | Quadra importa Marangatu, Excel y respaldo. |
| Exportar a Hechauka v3.x | Sí (`formularioOficial.js`, `ImportarExportar.jsx`) | Paridad. Verificar versión. |
| Exportar a Marangatu RG 90/2021 | Sí | Paridad. Verificar opciones de inclusión. |
| Importar CDCs (documentos electrónicos) | En progreso (SIFEN) | Quadra tiene la lógica de CDC/XML, pendiente de probar con certificado real. |
| Ábaco Facturación (ventas, compras, NC, recibos) | En progreso (SIFEN) | Ábaco lo vende como módulo aparte con contrato. |
| Balance RG 49/14 con Anexos 1 y 2 | Sí | Quadra tiene Anexos 1, 2 y 5 de notas. |
| Balance 49/14 a 5 años | Sí | Quadra tiene comparativo de varios ejercicios. |
| Balance 173/04 | No (verificar) | Norma anterior. Quadra usa RG 49/14. |
| Sumas y saldos | Sí | Paridad. |
| Plan de cuentas con Mayorizador e Imputable | Sí (verificar) | Quadra tiene plan base RG 49/14 con cuentas propias. |
| Personas (padrón de todo el país, 179.542 registros) | No | Quadra tiene padrón DNIT para autocompletar RUC y nombre. Ábaco lo expone como listado. |
| Revalúo: bienes separados hasta 2019 y desde 2020 | No (verificar) | Quadra usa tipos del Decreto 6105. |
| Coeficientes de revalúo por año (2005 a 2026) | Verificar | |
| Cuadro de revalúo con descargas RG 49/14, RG 94/16 y RG 77/20 | Verificar | Quadra tiene RevaluoDepreciacion. Verificar si descarga los formatos. |
| Cotizaciones de moneda extranjera | Verificar | |
| Timbrados con vencimientos y cotejo de documentos usados | Sí (parcial) | Quadra tiene control de numeración (faltantes y repetidos). Ábaco tiene vencimientos y cotejo contra el rango. |
| Talonarios de recibo | No (verificar) | |
| Hoja rubricada con firma digital | No (verificar) | |
| Auditoría de movimientos (quién creó o modificó cada documento) | Sí | Quadra tiene auditoría. Verificar granularidad. |
| Movimientos por usuario | Sí | Paridad. |
| Anexo exportador (compras por proveedor) | Verificar | |
| Documentos con diferencias | No (verificar) | Idea para copiar. |
| Comprobantes registrados | Verificar | |
| Documentos a cobrar y a pagar, con saldos | Sí | Paridad. |
| Informe RG 55/2020 | Sí | Paridad. |
| Formularios 120 v3 y v4 | Parcial | Quadra tiene 120 (verificar versión). |
| Formulario 145 y 126 | No (verificar) | |

## Ideas para copiar o mejorar

1. **Documentos con diferencias**: lista de discrepancias entre el libro y el documento. Ábaco lo tiene como informe auxiliar.
2. **Cotejar documentos utilizados**: cruce de números usados contra el rango autorizado del timbrado.
3. **Vencimientos de timbrados** con rango de fechas configurable.
4. **Hoja rubricada con firma digital** y numeración configurable.
5. **Exportar a Excel y CSV en cada informe**: en Ábaco casi todos los informes tienen Exportar XLS. Verificar en Quadra.
6. **Separar bienes y grupos por año de vigencia** (antes y después de 2020).
7. **Formularios 145 y 126**: confirmar si son necesarios para los clientes de Quadra.
8. **Importar Tesakã** como formato de importación de retenciones.
9. **Balance 173/04**: solo si hay clientes que todavía lo necesitan.
10. **Auditoría con filtros** por usuario, estado (creado o modificado) y tipo de documento, con exportación a CSV. Ábaco la pagina en 2.185 páginas.

## Qué no se pudo verificar

- **Ábaco Facturación**: no está habilitado para este contribuyente, así que no se vieron sus pantallas. Lo que se describe viene de su nombre y de la pantalla de bloqueo.
- **Importar-Exportar, Hechauka y Marangatu**: se vieron los parámetros, pero no el archivo generado (no se descargó nada).
- **Importar Tesakã**: se vio la pantalla de carga, no el resultado de una importación.
