# Quadra vs. Ábaco: revisión del código por función

Fecha: 2026-12-01
Alcance: código de `frontend/src/components/contable/` y `frontend/src/services/`. Solo lectura. Se revisó la existencia de cada función, no su funcionamiento en pantalla.

Esta tabla reemplaza las filas marcadas "verificar" de [informe-abaco-vs-quadra.md](informe-abaco-vs-quadra.md) y [informe-abaco-funciones-por-modulo.md](informe-abaco-funciones-por-modulo.md). Donde esta tabla y las anteriores difieran, vale esta.

## Resultado por función de Ábaco

| Función de Ábaco | Quadra | Dónde (archivo) | Detalle |
|---|---|---|---|
| Libro compra y venta, con filtro de período | Sí | `Libros.jsx`, `Comprobantes.jsx` | Compras y ventas cargadas, libros con período. |
| Notas de crédito, compra y venta | Sí | `NotasCredito.jsx` | |
| Notas de débito, compra y venta | Sí (corregido) | `services/contabilidad.js:201,204` (`nd-compra`, `nd-venta`) | Existen como tipos de comprobante y en los libros. Faltaba la entrada en el menú: se agregó en Movimientos → Notas de Débito. Mi revisión anterior dijo "no" por error. |
| Recibos de cobro y de pago | Sí | `Recibos.jsx` | |
| Talonarios de recibo | Parcial | `Recibos.jsx` | Se menciona "talonario" en el módulo de recibos. Verificar si administra la numeración como Ábaco. |
| Retenciones IVA emitidas y sufridas | Sí | `Retenciones.jsx` | |
| Importar Tesakã (retenciones) | **No** | — | No hay importador de Tesakã. "Tesakã" aparece solo como etiqueta en `services/informes.js:70,75`. |
| Importar registro de comprobantes RG 90 (Marangatu) | Sí | `ImportarExportar.jsx:46-61, 213-224` | Lee el "Tipo de Registro" (COMPRAS/VENTAS) del archivo de Marangatu. |
| Exportar a Marangatu RG 90/2021 | **No** | — | Quadra importa el registro de Marangatu. No genera archivo para Marangatu. |
| Exportar a Hechauka v3.x | **No** | — | No hay ninguna referencia a Hechauka en `frontend/src` ni en `backend`. Mi informe anterior lo daba como "Sí": era un error. |
| Importar CDCs (documentos electrónicos) | Parcial | `services/sifen.js`, `backend/services/sifen/` | Hay lógica de CDC/XML de SIFEN, pendiente de prueba con certificado real. No es el mismo flujo que el importador de Ábaco. |
| Ábaco Facturación (ventas, compras, NC, recibos) | Parcial | `backend/routes/sifen.js` | Equivalente en progreso. No hay pantallas de facturación emitidas dentro de contable. |
| Balance RG 49/14 (Anexos 1 y 2) | Sí | `Balances.jsx` | Anexos 1 y 2, comparativo, Excel (`excelAnexos`). |
| Balance 49/14 a 5 años | Sí | `Balances.jsx` | Comparativo de varios ejercicios. |
| Balance Resolución 173/04 | **No** | — | No hay referencia. Quadra usa RG 49/14. |
| Sumas y saldos | Sí | `Balances.jsx`, `balancesExcel.js` | Excel con `excelSumasSaldos`. |
| Plan de cuentas (Mayorizador / Imputable) | Sí | `Catastros.jsx` (`PlanCuentas`) | Base RG 49/14 con cuentas propias. |
| Personas (padrón de 179.542) | Parcial | `services/rucDnit.js`, `CampoDnit.jsx` | Padrón DNIT para autocompletar RUC y nombre. No hay listado navegable. |
| Revalúo: bienes separados hasta 2019 y desde 2020 | Parcial | `ActivosFijos.jsx` | Quadra usa tipos del Decreto 6105 y el método RG 77/20. No separa por año de compra en la pantalla. |
| Coeficientes de revalúo por año | Sí | `ActivosFijos.jsx:411-541, 683-685` | Coeficiente por año, aplicado a los bienes revaluables. |
| Cuadro de revalúo con descarga RG 49/14, RG 94/16 y RG 77/20 | Parcial | `cuadroDepreciacionExcel.js` | Excel del anexo RG 77/20 ("sustituye al de la RG 94/16"). No hay descarga RG 49/14 ni RG 94/16. |
| Grupos de bienes (con cuenta contable) | Verificar | `ActivosFijos.jsx` | No revisé el detalle de la pantalla de grupos. |
| Cotizaciones de moneda extranjera | Parcial | `Comprobantes.jsx:410`, `NotasCredito.jsx:225`, `Recibos.jsx:173` | Trae la cotización por fecha desde la API al cargar cada comprobante. No hay tabla de cotizaciones para administrar. |
| Timbrados: vencimientos | Sí | `InformesVarios.jsx:407` (`InfTimbrados`) | Vigencia y uso de timbrados. |
| Timbrados: control de numeración (faltantes y repetidos) | Sí | `InformesVarios.jsx:482` (`InfNumeracion`) | Detecta faltantes y repetidos. |
| Cotejar documentos utilizados contra el rango del timbrado | Parcial | `InformesVarios.jsx:482` | Mismo control de numeración. Verificar si permite cotejar por rango ingresado a mano como Ábaco. |
| Hoja rubricada | Sí | `InformeLibro.jsx:223, 363-383` | Hoja rubricada con folio y transporte (Van/Vienen). |
| Hoja rubricada con rúbrica digital (archivo de firma) | **No** | — | No hay carga de archivo de rúbrica. |
| Libro diario y mayor | Sí | `Libros.jsx` (`LibroDiario`, `LibroMayor`) | |
| Libro inventario | Sí | `Informes.jsx` (`LibroInventario`) | |
| Movimientos por usuarios | Sí | `InformesVarios.jsx:565` (`InfUsuarios`) | |
| Auditoría de movimientos | Sí, **más detallada** | `InformesVarios.jsx:630` (`InfAuditoria`) | Registra los campos cambiados con valor antes y después. Filtros por usuario, acción, colección, rango de fechas y búsqueda. No encontré exportación CSV. |
| Documentos con diferencias | **No** | — | No hay informe de discrepancias entre libro y documento. |
| Comprobantes registrados | **No** | — | |
| Anexo exportador (compras por proveedor) | **No** | — | |
| Documentos a cobrar y a pagar | Sí | `FacturasPendientes.jsx` | |
| Informe RG 55/2020 | Sí | `InformesVarios.jsx:695` (`InfRG55`) | |
| Retenciones (informe) | Sí | `InformesVarios.jsx:96` (`InfRetenciones`) | |
| Recibos (informe) | Sí | `InformesVarios.jsx:325` (`InfRecibos`) | |
| Formulario 120 (IVA) | Sí | `services/formularios.js:18` | Versiones v3 y v4 de Ábaco: no distingo versiones en Quadra. |
| Formularios 515, 516, 500, 501 | Sí | `services/formularios.js:19-22` | Están en Quadra y no aparecen en la lista de Ábaco que revisé (Ábaco tiene 145 y 126 en su lugar). |
| Formulario 145 | **No** | — | Aparece solo como campo de selección en `NotasCredito.jsx:456` y `Retenciones.jsx:397`, no como formulario exportable. |
| Formulario 126 | **No** | — | |

## Resumen para decidir

**Quadra no tiene y Ábaco sí (y conviene evaluar):**
1. ~~Notas de débito como módulo~~ (corregido: existen, y ahora tienen entrada en el menú).
2. Exportación a Hechauka v3.x. Es un hueco real y un requisito de la DNIT.
3. Exportación a Marangatu RG 90/2021. Quadra solo importa.
4. Importador de Tesakã.
5. Documentos con diferencias.
6. Anexo exportador.
7. Descarga del cuadro en formatos RG 49/14 y RG 94/16.
8. Hoja rubricada con rúbrica digital.
9. Formularios 145 y 126.
10. Balance 173/04 (probablemente no hace falta: norma anterior).

**Quadra tiene y Ábaco no mostró (ventajas):**
- Auditoría con detalle de campos cambiados antes y después.
- Conciliación bancaria, padrón DNIT y timbrado a proveedor (ya descritos en el informe principal).

**Verificar antes de decidir:**
- Talonarios de recibo: cuánto de la numeración administra Quadra.
- Grupos de bienes: detalle de la pantalla.
- Cotizaciones: si hace falta una tabla administrable o basta con la consulta por fecha.
- Personas: si hace falta un listado navegable del padrón DNIT.
