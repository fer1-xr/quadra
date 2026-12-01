# Informe: Ábaco (app.abaco.com.py/contabilidad) vs. Quadra

Fecha: 2026-12-01

## Alcance y limitaciones

- Los menús internos de Ábaco salen de la app misma, con la sesión del usuario en el contribuyente de prueba **A & Z SRL** (ejercicio 2026). Se leyeron los menús; no se abrió ni modificó ningún formulario ni dato.
- La web pública (`abaco.com.py/sistema-contable` y `/factura-electronica`) muestra lo que el proveedor promociona.
- Lo de Quadra sale del código del repo (`frontend/src/components/contable/MenuContable.jsx`, `Contabilidad.jsx`, servicios y memorias del proyecto).
- Para el detalle de cada pantalla (campos, validaciones, exportes) hace falta abrirlas una por una; este informe compara a nivel de menú.

## 0. Menús internos de Ábaco (verificados en la app)

- **Catastros:** Cotizaciones; Revalúo & Depreciación (Bienes del activo fijo hasta 2019 y desde 2020, Coeficientes de revalúo, Grupos de bienes hasta 2019 y desde 2020, Cuadro de revalúo y depreciación); Personas; Plan de cuentas; Configuraciones (Timbrados, Talonarios de recibo).
- **Movimientos:** Asientos manuales; Libros (Compra, Venta); Notas de crédito (compra, venta); **Notas de débito (compra, venta)**; Recibos (cobro, pago); Retenciones IVA (emitidas, sufridas).
- **Informes:** Balance General (Comparativo, Res. 173/04, Res. 49/14, Sumas y saldos, 49/14 a 5 años); Contribuyentes; Documentos (a cobrar, a pagar); Hoja rubricada; Libros (Anexo exportador, Compra, Diario, Mayor, Venta, Inventario); Personas; Plan de cuentas; Retenciones; Bienes del activo fijo; Recibos (cobro, pago); Timbrados (vencimientos, cotejar documentos utilizados); Movimientos por usuarios; Auditoría de movimientos; Informe RG 55/2020 (compra/venta IRE-IRP); Informes auxiliares (documentos con diferencias, comprobantes registrados).
- **Importar-Exportar:** Importar Tesakã (retenciones emitidas y sufridas); Exportar a Hechauka v3.x; Exportar a Marangatu (RG 90/2021); Importar CDCs (normal y documentos marginales); **Ábaco Facturación** (ventas, compras, notas de crédito y recibos de cobro y pago).
- **Formularios:** 120 v3, 120 v4, **145**, **126**.
- **Utilidades y soporte:** chat en línea, compartir pantalla (TeamViewer), datos técnicos, actualizar caché, encuesta NPS, programa de participación, mi cuenta.

## 0b. Funciones de cada menú

Detalle verificado módulo por módulo, con columnas, filtros y botones: [docs/informe-abaco-funciones-por-modulo.md](docs/informe-abaco-funciones-por-modulo.md). Esa versión reemplaza las descripciones de esta sección.

Pantallas abiertas en modo solo lectura están marcadas con (✔). Las demás se describen por el nombre de la opción y la ayuda que muestra el menú.

**Catastros** (datos base del contribuyente)
- **Cotizaciones:** tabla de cotizaciones para convertir montos extranjeros a guaraníes. (sin abrir)
- **Revalúo & Depreciación:** Bienes del activo fijo (separados en "hasta 2019" y "2020 en adelante"); Coeficientes de revalúo; Grupos de bienes (también separados por año); Cuadro de revalúo y depreciación con el cálculo del ejercicio. (sin abrir, salvo la lista del cuadro)
- **Personas:** directorio de clientes y proveedores con RUC, nombre y datos fiscales. (sin abrir)
- **Plan de cuentas:** cuentas contables del contribuyente. (sin abrir)
- **Configuraciones → Timbrados (✔):** lista de timbrados con Número, Tipo de documento (factura, nota de crédito), P.E. (punto de expedición), Vencimiento, Inicial y Final de la numeración. Botones Nuevo, Modificar y Eliminar.
- **Configuraciones → Talonarios de recibo:** numeración de los recibos. (abierto, sin registros visibles)

**Movimientos** (carga diaria de documentos)
- **Asientos manuales (✔):** asientos contables a mano, con filtro por período (año y mes), columnas Fecha, Concepto y Total, y botones Nuevo, Modificar, Eliminar, Imprimir e Importar.
- **Libros → Libro Compra (✔):** facturas recibidas con filtro por período. Columnas Factura, Timbrado, Tipo, Fecha, RUC, Proveedor, C.V. (condición de venta), Moneda, Total y CDC. Botones: Nuevo, Modificar, Eliminar, **Importar Ábaco Facturación**, **Importar Marangatu**, **Importar** y **Nuevo documento marginal**.
- **Libros → Libro Venta:** igual que compra, para facturas emitidas. (sin abrir)
- **Notas de crédito** (compra y venta) y **Notas de débito** (compra y venta): carga de notas, cada una con su propio libro. (sin abrir)
- **Recibos** (cobro y pago): recibos de cobro emitidos y de pago recibidos. (sin abrir)
- **Retenciones I.V.A.** (emitidas y sufridas): retenciones de IVA practicadas y recibidas. (sin abrir)

**Informes** (salida para el contador y la DNIT)
- **Balance General:** Comparativo, Resolución 173/04, Resolución 49/14, Sumas y saldos, y Balance 49/14 a 5 años (12 meses por ejercicio). (sin abrir)
- **Contribuyentes:** cartera de clientes y proveedores. (sin abrir)
- **Documentos:** Documentos a cobrar y Documentos a pagar. (sin abrir)
- **Hoja rubricada:** hojas de libros para rubricar ante la DNIT. (sin abrir)
- **Libros:** Anexo exportador, Libro Compra, Libro Diario, Libro Mayor, Libro Venta y Libro Inventario. (sin abrir)
- **Personas, Plan de cuentas, Retenciones, Bienes del activo fijo:** listados de cada registro. (sin abrir)
- **Recibos** (cobro y pago) y **Timbrados:** Vencimientos de timbrados y Cotejar documentos utilizados (compara los números usados contra el timbrado). (sin abrir)
- **Movimientos por usuarios:** qué usuario cargó qué. (sin abrir)
- **Auditoría de movimientos:** registro de altas, cambios y bajas de documentos. (sin abrir)
- **Informe RG 55/2020:** compra/venta IRE-IRP. (sin abrir)
- **Informes auxiliares:** Documentos con diferencias y Comprobantes registrados. (sin abrir)

**Importar-Exportar** (intercambio con otros sistemas)
- **Importar Tesakã:** retenciones emitidas y sufridas desde el archivo de Tesakã. (sin abrir)
- **Exportar a Hechauka v3.x:** archivo para cargar en Hechauka. (sin abrir)
- **Exportar a Marangatu (RG 90/2021):** archivo para la DNIT. (sin abrir)
- **Importar CDCs:** documentos electrónicos por CDC, normales y marginales. (sin abrir)
- **Ábaco Facturación:** facturas emitidas y recibidas, notas de crédito y recibos gestionados en el módulo de facturación (ventas, compras, notas de crédito, recibos de cobro y pago). (sin abrir)

**Formularios**
- **Formulario 120 v3 y v4, 145 y 126:** formularios de declaración con los datos de la empresa. (sin abrir)

**Barra superior y utilidades**
- **Cambiar contribuyente:** vuelve a la lista de empresas.
- **Usuario:** perfil, mi cuenta, programa de participación, compartir pantalla (TeamViewer), datos técnicos, actualizar caché, chat en línea.
- **Encuesta NPS:** encuesta de satisfacción dentro de la app.

**Comparación rápida con Quadra según estos menús:**
- **Quadra no tiene como módulo:** notas de débito (solo aparecen en `backend/server.js:411` como texto que reconoce el clasificador de documentos); formularios 145 y 126; Anexo exportador; Documentos con diferencias; Cotejar documentos utilizados; Importar CDCs (Quadra lo tiene en progreso con SIFEN); Talonarios de recibo; Importar Tesakã (Quadra importa Marangatu, Excel y respaldo).
- **Ábaco tiene separado y Quadra lo cubre en otro lado:** Balance comparativo y 5 años (Quadra tiene 5 años y comparativo en RG 49/14); Revalúo con grupos y coeficientes separados por año 2020 (Quadra usa tipos del Decreto 6105).
- **Mejor en Quadra:** conciliación bancaria, padrón DNIT, timbrado a proveedor, Anexo 5 de notas en Word y PDF, asientos con reversión, y los módulos de gestión personal y empresa.
- **Copiar de Ábaco:** separar grupos de bienes y coeficientes por año; la hoja rubricada; el informe de documentos con diferencias; y la cotejación de documentos usados contra el timbrado.

## 1. Lo que ofrece Ábaco (según su web pública)

**Posicionamiento:** sistema contable online para estudios contables y contribuyentes en Paraguay. Empresa: Flaro Sistemas (desde 2006); sistema online desde 2014. Cifras que publican: 6.803 usuarios activos, 36.882 contribuyentes, 211 emisores electrónicos, más de 14 millones de documentos electrónicos procesados. Promesa principal: ahorro de hasta 60% en mano de obra por registro automático de documentos.

**Módulos y funciones publicados:**
- Libros de compras y ventas; libros diario y mayor.
- Estados financieros y flujo de caja (RG 49/14).
- Documentos a cobrar y pagar.
- Balances impositivos.
- Correlación de número de documentos.
- Control e importación de retenciones.
- Formularios: 500 V1 y V2, 120 V4, 104, RG 55/2020, 515 IRP-SP, 516 IRP-GC, IRE General, IRE Simple, RE Simple, IRP e IVA General.
- Cuadro de revalúo y depreciación (RG 94/16 y RG 77/20).
- Importación de datos de compra y venta.
- Exportación a Marangatu (RG 90/21) y Hechauka.
- Libros legales y declaración jurada exportable a Excel.
- Factura electrónica (producto separado): emisión en segundos, autocompletado de clientes, productos e IVA, acceso remoto para el contador.

**Comercial:**
- Prueba gratis: 3 días (contable) y 7 días (factura electrónica), con registro en formulario y acceso inmediato.
- Planes por cantidad de contribuyentes: Bienvenida (5), Expansión (10), Avanzado (25), Personalizado (más de 25). Los precios no se ven en la web (aparecen como "--").
- Soporte gratuito por WhatsApp, chat y correo; actualizaciones gratuitas.
- Blog de contabilidad como contenido de captación.
- Testimonios de estudios contables y contadores independientes.

## 2. Lo que ya tiene Quadra

| Área | Ábaco | Quadra | Estado |
|---|---|---|---|
| Libros compras/ventas | Sí | Sí (Movimientos → Compras, Ventas) | Paridad |
| Diario y mayor | Sí | Sí (`ct-diario`, `ct-mayor`) | Paridad |
| Documentos a cobrar/pagar | Sí | Sí (Facturas pendientes de pago/cobro) | Paridad |
| Correlación de número de documentos | Sí | Sí (Timbrados → control de numeración: faltantes y repetidos) | Paridad |
| Retenciones (control e importación) | Sí | Sí (Retenciones IVA emitidas/recibidas, informe de retenciones) | Paridad |
| Revalúo y depreciación | Sí (RG 94/16, RG 77/20) | Sí (Revalúo & Depreciación; tipos del Decreto 6105/2021) | Paridad |
| Formularios | 500, 120, 515, 516, IRE, IRP, IVA, 104 | 120, 500, 501, 515, 516; IRE General/Simple, IRP-RSP, IRP-RGC, IVA | Revisar: no encontré el 104 ni RE Simple |
| Estados financieros | RG 49/14, flujo de caja | Balance RG 49/14 (Anexos 1 y 2, comparativo, de 5 años), sumas y saldos, Anexo 5 de notas (Word y PDF), estado de resultados | Quadra va más allá en notas y comparativos |
| Exportación a Marangatu / Hechauka | Sí | Sí (ImportarExportar, formularioOficial) | Paridad |
| Importación | Compras y ventas | Importar Marangatu, Excel o respaldo | Paridad o mejor |
| Libros legales / declaración jurada a Excel | Sí | Sí (libros, informes, exportar) | Paridad |
| Informe RG 55/2020 | Sí | Sí (Ventas e ingresos, compras y egresos) | Paridad |
| Resumen de IVA / IRP | No se publicó | Sí (PDF con gráficos) | Ventaja Quadra |

**Lo que Quadra tiene y Ábaco no publica:**
- Conciliación bancaria desde el libro del usuario y un extracto PDF, con dos lados enfrentados.
- Padrón DNIT para autocompletar RUC y nombre.
- Timbrado vinculado a proveedor, con un padrón compartido alimentado por las conciliaciones RG 90.
- Asientos manuales con reversión (contraasiento).
- Auditoría de movimientos y movimientos por usuario.
- Activos fijos con tipos del Decreto 6105.
- Ingresos y egresos (IRP-RSP y RESIMPLE).
- Cotizaciones, recibos de cobro y pago, notas de crédito por compra y venta.
- Módulos fuera de contabilidad: Control de Pagos (pólizas y préstamos), liquidación salarial, dashboard, metas, notas y reuniones, OCR, historial, guardado en la nube.

**Lo que Quadra todavía no tiene:**
- **Factura electrónica (SIFEN) probada en producción.** Hay código en `backend/services/sifen/` y `backend/routes/sifen.js`, pero el proyecto registra que falta probarlo con certificado real. Es el punto donde Ábaco más se vende como producto aparte.
- Prueba gratis con alta automática y planes publicados por número de contribuyentes.
- Blog o contenido de captación.
- Soporte publicado (WhatsApp, chat) en la web pública.

## 3. Qué copiar y cómo mejorarlo

1. **Factura electrónica como producto estrella.** Ábaco la presenta por separado con su propia prueba. En Quadra, SIFEN debería completarse y probarse con certificado real antes de promocionarla. Mejora posible: que el timbrado y la numeración de SIFEN alimenten directamente los libros de ventas y el control de numeración, algo que Ábaco no muestra.
2. **Prueba gratis con acceso inmediato y planes por contribuyentes.** Copiar la estructura de planes (5, 10, 25, más de 25). Mejora: mostrar el precio y la comparación de planes en el landing de Quadra, que hoy no tiene esa información visible.
3. **Soporte y contacto visibles.** WhatsApp, correo y chat aparecen en primer plano en Ábaco. Quadra debería poner el mismo acceso en la landing.
4. **Prueba de los formularios 104 y RE Simple.** Confirmar si hacen falta. Si el cliente de Ábaco los necesita, son un hueco concreto.
5. **Blog y contenido SEO.** Ábaco capta clientes con artículos de normativa. Quadra puede hacer lo mismo con las RG 49/14, RG 90/21 y RG 55/2020 que ya trabaja en el código.
6. **Testimonios con cifras.** Ábaco muestra clientes, contribuyentes y documentos procesados. Quadra puede mostrar cifras similares cuando las tenga.

Mejoras sobre Ábaco que ya tiene Quadra y conviene destacar: la conciliación bancaria con extracto PDF, el padrón DNIT para autocompletar, el balance RG 49/14 con notas y comparativos de varios años, y los módulos de gestión personal y de empresa (pagos, salarios, metas) que Ábaco no ofrece.

## 4. Próximos pasos sugeridos

- El usuario inicia sesión en Ábaco en el panel del navegador y avisa. Recorro los menús internos y completo las filas que hoy son "no publicado".
- Revisar si el formulario 104 y RE Simple están en el alcance de Quadra.
- Priorizar la prueba de SIFEN con certificado real.
- Definir el precio de los planes de Quadra antes de publicarlos.
