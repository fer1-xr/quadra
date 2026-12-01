// Catálogo de lecciones del día (Ley 6380, laboral, sociedades, NIIF y finanzas).
// Cada día del calendario se asigna una lección distinta. El orden se mezcla con una
// semilla fija, así todos los usuarios ven la misma lección el mismo día, y el ciclo
// no repite lecciones hasta agotar el catálogo.
//
// Para agregar lecciones: añade un objeto al array LECCIONES con la misma forma.

export const CATEGORIAS = {
  LEY_6380: 'Ley 6380',
  NIIF: 'NIIF',
  FINANZAS: 'Finanzas',
  LABORAL: 'Laboral',
  SOCIEDADES: 'Sociedades',
}

const IMAGENES = [
  'https://images.unsplash.com/photo-1554224311-beee415c15c7?w=800&h=400&fit=crop',
  'https://images.unsplash.com/photo-1579532537598-459e926db39f?w=800&h=400&fit=crop',
  'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=800&h=400&fit=crop',
  'https://images.unsplash.com/photo-1552664730-d307ca884978?w=800&h=400&fit=crop',
  'https://images.unsplash.com/photo-1527482797697-8795b1a55a45?w=800&h=400&fit=crop',
]

// Cada sección: { titulo, texto (opcional), puntos (opcional) }
const LECCIONES = [
  // ───────── Ley 6380 y normas tributarias ─────────
  {
    id: 'l6380-que-es',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: la ley tributaria vigente',
    resumen: 'La Ley 6380/2019 moderniza y simplifica el sistema tributario. Reúne los impuestos a la renta (IRE, IDU, IRP, INR) y al consumo (IVA, ISC).',
    secciones: [
      { titulo: 'Cómo está organizada', puntos: ['Libro I: IRE, IDU, IRP e INR', 'Libro II: IVA e ISC', 'Libro III: disposiciones generales, por donde conviene empezar a leer'] },
      { titulo: 'Orden de lectura', texto: 'Primero la ley, después el decreto de cada impuesto y al final las resoluciones generales. El decreto explica; no puede contradecir a la ley.' },
    ],
  },
  {
    id: 'l6380-regimenes',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: General, Simple o RESIMPLE',
    resumen: 'El régimen del IRE depende del tipo de contribuyente y de sus ingresos del año anterior.',
    secciones: [
      { titulo: 'Los tres regímenes', puntos: ['RESIMPLE: unipersonales hasta ₲ 80.000.000; cuota mensual de ₲ 20.000 a ₲ 80.000, que se paga por trimestre', 'Simple: unipersonales hasta ₲ 2.000.000.000 que no importan ni exportan', 'General: sociedades y el resto'] },
      { titulo: 'Clave del Simple', texto: 'La renta es la menor entre la real y el 30 % de la facturación sin IVA. Sobre esa renta se aplica el 10 %.' },
    ],
  },
  {
    id: 'l6380-deducible',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: cuándo un gasto es deducible',
    resumen: 'Cuatro condiciones que deben cumplirse juntas. Si falta una, el gasto suma a la renta.',
    secciones: [
      { titulo: 'Condiciones (art. 14)', puntos: ['Necesario para obtener y mantener la fuente', 'Erogación real', 'Documentado y con la retención hecha, si correspondía', 'Con autofactura, a precio no superior al de mercado'] },
      { titulo: 'No deducibles', texto: 'El propio IRE, multas y recargos, gastos personales de socios, utilidades a reserva o capital y el IVA recuperable.' },
    ],
  },
  {
    id: 'l6380-uno',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: el tope conjunto del 1 %',
    resumen: 'Algunos gastos se deducen solo hasta el 1 % del ingreso bruto, todos sumados.',
    secciones: [
      { titulo: 'Qué entra en la suma', puntos: ['Remuneración del personal superior que es socio o accionista', 'Servicios de personas no contribuyentes de IRP o INR', 'Donaciones y gastos a favor del personal', 'Compras a contribuyentes del RESIMPLE'] },
      { titulo: 'Ejemplo', texto: 'Con ingresos por 4.800 millones, el tope es 48. Si la suma llega a 215, son no deducibles 167 millones.' },
    ],
  },
  {
    id: 'l6380-perdidas',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: pérdidas fiscales y contables',
    resumen: 'Son dos cuentas distintas. La fiscal baja el impuesto; la contable limita lo que se puede repartir.',
    secciones: [
      { titulo: 'Pérdida fiscal', puntos: ['Se arrastra hasta 5 ejercicios', 'Cada año se compensa hasta el 20 % de la renta neta'] },
      { titulo: 'Pérdida contable', texto: 'Se absorbe con utilidades antes de distribuir (Ley 1034/83, art. 93). Que la asamblea absorba una pérdida no consume el saldo fiscal.' },
    ],
  },
  {
    id: 'l6380-anticipos',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: anticipos del IRE',
    resumen: 'Cuatro cuotas a cuenta del ejercicio en curso, según el promedio de tres ejercicios (RG 123/2022).',
    secciones: [
      { titulo: 'El cálculo', puntos: ['Promedio del impuesto de 3 ejercicios: un ejercicio sin declarar cuenta como cero', 'Solo si el promedio supera ₲ 10.000.000', 'Menos las retenciones del último ejercicio y el saldo a favor', 'Cuota: 25 %'] },
      { titulo: 'Cuándo', texto: 'Con cierre en diciembre: mayo, julio, septiembre y noviembre en el General; abril, junio, agosto y octubre en el Simple.' },
    ],
  },
  {
    id: 'l6380-idu',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: cuándo nace el IDU',
    resumen: 'El impuesto a los dividendos es del 8 % para residentes y del 15 % para no residentes.',
    secciones: [
      { titulo: 'Presunciones de distribución', puntos: ['Préstamos al dueño, socio o accionista', 'Faltante de caja mayor al 10 % del saldo del balance', 'Retiros o uso personal sin contraprestación'] },
      { titulo: 'Operativa', texto: 'Obligación 726: el comprobante se emite en Marangatu y se paga hasta el día 13 del mes siguiente. La declaración informativa vence en el sexto mes tras el cierre.' },
    ],
  },
  {
    id: 'l6380-irp',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: el IRP no se apaga solo',
    resumen: 'Quien ya está inscripto en servicios personales presenta aunque el año no llegue a ₲ 80.000.000.',
    secciones: [
      { titulo: 'Tasas', puntos: ['8 % hasta ₲ 50.000.000', '9 % hasta ₲ 150.000.000', '10 % sobre lo que exceda'] },
      { titulo: 'El cese', texto: 'Con dos ejercicios seguidos sin superar los ₲ 80.000.000 se puede presentar la declaración con carácter de cese (Decreto 3184/2019, art. 62).' },
    ],
  },
  {
    id: 'l6380-rgc',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Ley 6380: ganancias de capital',
    resumen: 'El IRP-RGC grava al 8 % ventas de bienes, alquileres y otras rentas del capital.',
    secciones: [
      { titulo: 'La base, siempre la menor', puntos: ['Venta de bienes: renta real o 30 % del precio', 'Alquileres: renta real o 50 % del precio'] },
      { titulo: 'El IVA de la venta', texto: 'Inmueble de persona física: 5 % sobre el 30 % del precio. Rodado con crédito usado: 10 % sobre el 30 %.' },
    ],
  },
  {
    id: 'l6380-rg90',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'RG 90: qué se carga y qué se obtiene',
    resumen: 'Las facturas electrónicas y virtuales no se importan: se obtienen en Marangatu y se imputan.',
    secciones: [
      { titulo: 'Plazos (texto de la RG 12/2024)', puntos: ['955 mensual: mes subsiguiente al período', '956 anual: segundo mes tras el cierre', 'Sin movimiento también se confirma'] },
      { titulo: 'Imputación', texto: 'Cada comprobante va al menos a un impuesto que el contribuyente tenga activo en esa fecha.' },
    ],
  },
  {
    id: 'l6380-sifen',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'Factura electrónica: a quién le toca',
    resumen: 'La DNIT incorpora contribuyentes por grupos. La RG 52/2026 sumó los grupos 19 a 24.',
    secciones: [
      { titulo: 'Fechas', puntos: ['Grupo 21: 1 de diciembre de 2026', 'Grupo 22: 2 de marzo de 2027', 'Grupo 23: 1 de junio de 2027', 'Grupo 24: 1 de septiembre de 2027'] },
      { titulo: 'Antes de la fecha', texto: 'Firma electrónica, sistema de facturación propio o gratuito y baja de los preimpresos que sobren.' },
    ],
  },
  {
    id: 'l6380-rg49',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'RG 49/2026: utilidades y reservas en las notas',
    resumen: 'Las notas a los estados financieros deben mostrar de dónde salen y a dónde van las utilidades.',
    secciones: [
      { titulo: 'Qué exige', puntos: ['Conciliación de utilidades acumuladas', 'Utilidades susceptibles de distribución y su destino', 'Movimiento, objeto y origen de cada reserva'] },
      { titulo: 'Consejo', texto: 'Arme un cuadro por ejercicio con el acta de cada decisión. La suma de destinos tiene que dar la utilidad.' },
    ],
  },
  {
    id: 'l6380-cripto',
    categoria: CATEGORIAS.LEY_6380,
    titulo: 'RG 47/2026: informar criptoactivos',
    resumen: 'Nueva declaración informativa anual para quien opere más de US$ 5.000 al año.',
    secciones: [
      { titulo: 'A quién alcanza', puntos: ['Residentes que operan en plataformas del exterior o sin intermediario', 'Plataformas que operan en el país'] },
      { titulo: 'Cuándo', texto: 'Obligación 959. La primera declaración, por 2026, se presenta en marzo de 2027.' },
    ],
  },

  // ───────── Laboral ─────────
  {
    id: 'lab-libro',
    categoria: CATEGORIAS.LABORAL,
    titulo: 'Libro de Información Laboral digital',
    resumen: 'El REOP reemplaza a los libros en papel desde el ejercicio 2025 (Resolución MTESS 462/2026).',
    secciones: [
      { titulo: 'Cómo funciona', puntos: ['Se arma con lo comunicado: salarios, vacaciones, aguinaldo, permisos', 'Sin la liquidación de salarios del mes no se puede confirmar', 'Se rectifica hasta 30 días corridos después de confirmar'] },
      { titulo: 'Plazo y multa', texto: 'Confirmación hasta el último día hábil de marzo. Multa de 10, 20 o 30 jornales según haya hasta 30, hasta 50 o más trabajadores.' },
    ],
  },
  {
    id: 'lab-reop',
    categoria: CATEGORIAS.LABORAL,
    titulo: 'REOP: comunicar a tiempo',
    resumen: 'La liquidación de cada mes se comunica en el segundo mes siguiente, según la terminación del número patronal.',
    secciones: [
      { titulo: 'Multa por trabajador', puntos: ['Hasta 30 días de atraso: 1 jornal', 'De 31 a 45 días: 2 jornales', 'Desde 46 días: 3 jornales'] },
      { titulo: 'Antes de liquidar', texto: 'Cargue primero reposos, permisos y vacaciones del mes: cambian los días trabajados.' },
    ],
  },
  {
    id: 'lab-aguinaldo',
    categoria: CATEGORIAS.LABORAL,
    titulo: 'Aguinaldo: qué suma y qué no',
    resumen: 'Es la doceava parte de lo remunerativo del año y se paga hasta el 31 de diciembre.',
    secciones: [
      { titulo: 'No suma', puntos: ['Bonificación familiar', 'Viáticos con rendición de cuentas', 'Indemnizaciones', 'Premios extraordinarios sin habitualidad'] },
      { titulo: 'Regla práctica', texto: 'Si remunera el trabajo y es habitual, integra el aguinaldo. Salario, horas extras y comisiones siempre suman.' },
    ],
  },
  {
    id: 'lab-liquidacion',
    categoria: CATEGORIAS.LABORAL,
    titulo: 'Liquidación final: los conceptos',
    resumen: 'Lo que se paga depende de la causa de salida y de la antigüedad.',
    secciones: [
      { titulo: 'Preaviso (art. 87)', puntos: ['Hasta 1 año: 30 días', 'Hasta 5 años: 45 días', 'Hasta 10 años: 60 días', 'Más de 10 años: 90 días'] },
      { titulo: 'Indemnización (art. 91)', texto: 'Quince salarios diarios por año o fracción mayor a seis meses. Solo en despido injustificado o retiro justificado.' },
    ],
  },

  // ───────── Sociedades ─────────
  {
    id: 'soc-utilidad',
    categoria: CATEGORIAS.SOCIEDADES,
    titulo: 'De la utilidad contable a la distribuible',
    resumen: 'La última línea del Estado de Resultados no es lo que se puede repartir.',
    secciones: [
      { titulo: 'El camino', puntos: ['Utilidad después del IRE', 'Menos la reserva legal: 5 %, hasta el 20 % del capital', 'Menos las pérdidas acumuladas', 'Menos las reservas que decida la asamblea'] },
      { titulo: 'Capitalizar', texto: 'No paga IDU. Una reducción de capital posterior se trata como distribución.' },
    ],
  },
  {
    id: 'soc-asamblea',
    categoria: CATEGORIAS.SOCIEDADES,
    titulo: 'Asamblea ordinaria: antes y después',
    resumen: 'Se celebra dentro del cuarto mes tras el cierre y deja rastro en varios organismos.',
    secciones: [
      { titulo: 'Después de la asamblea', puntos: ['Acta firmada y libro de asistencia', 'Comunicación asamblearia', 'Actualización de estructura jurídica y beneficiario final', 'Declaración informativa del IDU'] },
      { titulo: 'Quién recibe la comunicación', texto: 'Las EAS, por el SUACE; las SA y SRL, por la dirección de personas jurídicas del MEF en el sistema SIARA.' },
    ],
  },

  // ───────── NIIF / NIC ─────────
  {
    id: 'niif-marco',
    categoria: CATEGORIAS.NIIF,
    titulo: 'Marco conceptual: activos, pasivos e ingresos',
    resumen: 'El marco conceptual define los elementos de los estados financieros. Entender estas definiciones permite decidir qué se reconoce y cuándo.',
    secciones: [
      { titulo: 'Definiciones', puntos: ['Activo: recurso controlado por la entidad, resultado de sucesos pasados, del que se esperan beneficios económicos futuros', 'Pasivo: obligación presente surgida de sucesos pasados, cuya liquidación implicará una salida de recursos', 'Ingreso: aumento de beneficios económicos en forma de entradas o incrementos de activos'] },
      { titulo: 'Idea clave', texto: 'Reconocer un elemento exige cumplir la definición y que exista una medición fiable. No basta con que el dinero "esté" en la empresa: debe haber control y beneficios futuros.' },
    ],
  },
  {
    id: 'nic1-presentacion',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 1: Presentación de estados financieros',
    resumen: 'La NIC 1 establece qué estados debe incluir un juego completo de estados financieros y cómo presentarlos de forma comparable.',
    secciones: [
      { titulo: 'Componentes del juego completo', puntos: ['Estado de situación financiera', 'Estado de resultados y otro resultado integral', 'Estado de cambios en el patrimonio', 'Estado de flujos de efectivo y notas'] },
      { titulo: 'Principios de presentación', texto: 'Se presenta información comparativa del período anterior, se mantiene la coherencia de la presentación y se indica claramente la base de preparación.' },
    ],
  },
  {
    id: 'nic2-inventarios',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 2: Inventarios al menor entre costo y valor neto realizable',
    resumen: 'Los inventarios se miden al menor valor entre su costo y su valor neto realizable. Esto evita inflar activos con mercadería que ya perdió valor.',
    secciones: [
      { titulo: 'Qué integra el costo', puntos: ['Precio de compra, aranceles y costos de transporte', 'Costos de transformación directos e indirectos', 'Otros costos necesarios para llevar el bien a su estado actual'] },
      { titulo: 'Fórmulas de costo', texto: 'Se permiten FIFO y promedio ponderado. El método UEPS (LIFO) no está permitido por la NIC 2.' },
    ],
  },
  {
    id: 'nic7-flujos',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 7: Estado de flujos de efectivo',
    resumen: 'El estado de flujos muestra de dónde vino y en qué se usó el efectivo. Una empresa puede tener utilidades y, aun así, quedarse sin caja.',
    secciones: [
      { titulo: 'Tres actividades', puntos: ['Operación: cobros y pagos del giro del negocio', 'Inversión: compra y venta de activos a largo plazo', 'Financiación: préstamos, aportes y pago de dividendos'] },
      { titulo: 'Métodos', texto: 'El flujo de operación puede presentarse por método directo o indirecto. Ambos deben conciliar con la misma variación de efectivo.' },
    ],
  },
  {
    id: 'nic8-politicas',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 8: Políticas contables, cambios y errores',
    resumen: 'La NIC 8 distingue entre cambio de política, cambio de estimación y corrección de error. Cada uno se trata de forma distinta.',
    secciones: [
      { titulo: 'Diferencias', puntos: ['Cambio de política: se aplica retrospectivamente', 'Cambio de estimación: se aplica de forma prospectiva', 'Error de período anterior: se corrige reexpresando las cifras comparativas'] },
      { titulo: 'Ejemplo', texto: 'Cambiar la vida útil estimada de un equipo es un cambio de estimación. Descubrir que una compra se registró dos veces es un error.' },
    ],
  },
  {
    id: 'nic12-impuestos',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 12: Impuesto a las ganancias diferido',
    resumen: 'El impuesto diferido surge cuando la base contable y la base fiscal de un activo o pasivo son distintas. Refleja impuestos que se pagarán o recuperarán en el futuro.',
    secciones: [
      { titulo: 'Concepto', texto: 'Una diferencia temporaria se revierte en el tiempo. Si genera impuestos futuros a pagar, se reconoce un pasivo por impuesto diferido; si genera ahorros, un activo.' },
      { titulo: 'Ejemplo frecuente', texto: 'La depreciación contable de un equipo puede ser distinta de la deducción fiscal, lo que origina un impuesto diferido.' },
    ],
  },
  {
    id: 'nic16-ppe',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 16: Propiedades, planta y equipo',
    resumen: 'Un elemento de propiedad, planta y equipo se reconoce como activo si genera beneficios futuros y su costo se mide con fiabilidad. Luego se deprecia de forma sistemática.',
    secciones: [
      { titulo: 'Reconocimiento', puntos: ['Se capitaliza el costo de adquisición y puesta en marcha', 'Los gastos de mantenimiento rutinario se llevan a resultados', 'Las mejoras que extienden la vida útil sí se capitalizan'] },
      { titulo: 'Depreciación', texto: 'Cada componente significativo se deprecia según su vida útil. El método (lineal, de unidades producidas, etc.) debe reflejar el patrón de consumo del beneficio.' },
    ],
  },
  {
    id: 'nic36-deterioro',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 36: Deterioro del valor de los activos',
    resumen: 'Si el valor en libros de un activo supera su importe recuperable, se debe reconocer una pérdida por deterioro.',
    secciones: [
      { titulo: 'Cuándo evaluar', texto: 'Se revisa el deterioro cuando hay indicios, como caídas fuertes del valor de mercado, cambios tecnológicos o resultados negativos sostenidos.' },
      { titulo: 'Importe recuperable', texto: 'Es el mayor entre el valor razonable menos costos de venta y el valor en uso (flujos futuros descontados).' },
    ],
  },
  {
    id: 'nic37-provisiones',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 37: Provisiones y pasivos contingentes',
    resumen: 'Una provisión se reconoce cuando existe una obligación presente, es probable una salida de recursos y el monto puede estimarse de forma fiable.',
    secciones: [
      { titulo: 'Tres condiciones', puntos: ['Obligación presente por un suceso pasado', 'Salida probable de recursos', 'Estimación fiable del monto'] },
      { titulo: 'Contingencias', texto: 'Si la salida es posible pero no probable, no se provisiona: se revela en las notas como pasivo contingente.' },
    ],
  },
  {
    id: 'nic24-partes',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIC 24: Información sobre partes relacionadas',
    resumen: 'Las operaciones con partes relacionadas deben revelarse para que los usuarios vean si se realizaron en condiciones de mercado o no.',
    secciones: [
      { titulo: 'Quiénes son partes relacionadas', puntos: ['Accionistas con control o influencia significativa', 'Directivos clave y su familia cercana', 'Entidades controladas o asociadas'] },
      { titulo: 'Qué revelar', texto: 'Naturaleza de la relación, montos de las operaciones, saldos pendientes y condiciones de pago o garantías.' },
    ],
  },
  {
    id: 'niif9-deterioro',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIIF 9: Pérdidas crediticias esperadas',
    resumen: 'La NIIF 9 exige estimar pérdidas esperadas por deudores desde el inicio, no solo cuando el cliente ya incumplió.',
    secciones: [
      { titulo: 'Enfoque', texto: 'Las cuentas por cobrar se evalúan con información histórica, condiciones actuales y previsiones futuras para estimar la pérdida crediticia esperada.' },
      { titulo: 'Práctica habitual', puntos: ['Agrupar cartera por antigüedad de saldos', 'Aplicar tasas de pérdida históricas ajustadas', 'Actualizar la estimación en cada cierre'] },
    ],
  },
  {
    id: 'niif13-valor-razonable',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIIF 13: Medición del valor razonable',
    resumen: 'El valor razonable es el precio que se recibiría por vender un activo, o se pagaría por transferir un pasivo, en una transacción ordenada entre participantes del mercado.',
    secciones: [
      { titulo: 'Jerarquía de datos', puntos: ['Nivel 1: precios cotizados en mercados activos', 'Nivel 2: datos observables distintos de precios cotizados', 'Nivel 3: supuestos no observables'] },
      { titulo: 'Clave', texto: 'Cuanto más bajo el nivel, más fiable la medición. Las revelaciones deben indicar qué nivel se usó.' },
    ],
  },
  {
    id: 'niif16-arrendamientos',
    categoria: CATEGORIAS.NIIF,
    titulo: 'NIIF 16: Arrendamientos y derecho de uso',
    resumen: 'El arrendatario reconoce en el balance un derecho de uso y un pasivo por arrendamiento, aunque el contrato sea de alquiler.',
    secciones: [
      { titulo: 'Qué se reconoce', puntos: ['Activo por derecho de uso', 'Pasivo por arrendamiento, medido al valor presente de los pagos', 'Gasto por depreciación e intereses en lugar de un alquiler lineal'] },
      { titulo: 'Excepciones', texto: 'Los arrendamientos de corto plazo (hasta 12 meses) y de activos de bajo valor pueden llevarse directamente a resultados.' },
    ],
  },

  // ───────── Finanzas ─────────
  {
    id: 'fin-flujo-caja',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Flujo de caja: por qué puede faltar efectivo aunque haya utilidad',
    resumen: 'La utilidad es un cálculo contable; el flujo de caja mide el dinero que realmente entra y sale. Un negocio rentable puede quebrar por falta de caja.',
    secciones: [
      { titulo: 'Causas comunes del desfase', puntos: ['Ventas a crédito con cobros lentos', 'Inventarios que inmovilizan dinero', 'Pagos de deudas y compra de activos'] },
      { titulo: 'Qué hacer', texto: 'Proyecte el flujo semanal o mensual, compare con lo real y actúe antes de que aparezca el faltante.' },
    ],
  },
  {
    id: 'fin-punto-equilibrio',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Punto de equilibrio: cuánto vender para no perder',
    resumen: 'El punto de equilibrio es el nivel de ventas en el que los ingresos cubren exactamente los costos. Por encima de ese nivel hay utilidad.',
    secciones: [
      { titulo: 'Fórmula en unidades', texto: 'Punto de equilibrio = Costos fijos ÷ (Precio de venta unitario − Costo variable unitario).' },
      { titulo: 'Ejemplo', texto: 'Costos fijos de 6.000.000 Gs, precio de 20.000 Gs y costo variable de 12.000 Gs: 6.000.000 ÷ 8.000 = 750 unidades para no perder.' },
    ],
  },
  {
    id: 'fin-van',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'VAN: valor presente neto de una inversión',
    resumen: 'El VAN descuenta los flujos futuros de un proyecto a valor de hoy. Si es positivo, el proyecto crea valor con la tasa exigida.',
    secciones: [
      { titulo: 'Fórmula', texto: 'VAN = −Inversión inicial + Σ Flujo(t) ÷ (1 + r)^t, donde r es la tasa de descuento.' },
      { titulo: 'Regla de decisión', puntos: ['VAN > 0: conviene invertir', 'VAN = 0: la inversión rinde exactamente la tasa exigida', 'VAN < 0: no conviene'] },
    ],
  },
  {
    id: 'fin-tir',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'TIR: la tasa que iguala el VAN a cero',
    resumen: 'La TIR es la tasa de descuento que hace que el VAN de un proyecto sea cero. Se compara con el costo de capital para decidir.',
    secciones: [
      { titulo: 'Lectura', texto: 'Si la TIR supera la tasa mínima exigida por los socios o el costo de financiamiento, el proyecto suele ser atractivo.' },
      { titulo: 'Cuidado', texto: 'Con flujos que cambian de signo varias veces, la TIR puede tener más de un resultado. Use el VAN como criterio principal.' },
    ],
  },
  {
    id: 'fin-liquidez',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Razón corriente y prueba ácida',
    resumen: 'Estos indicadores miden si la empresa puede pagar sus deudas de corto plazo con los activos que tiene a mano.',
    secciones: [
      { titulo: 'Fórmulas', puntos: ['Razón corriente = Activo corriente ÷ Pasivo corriente', 'Prueba ácida = (Activo corriente − Inventarios) ÷ Pasivo corriente'] },
      { titulo: 'Interpretación', texto: 'Una razón corriente menor a 1 indica que las deudas de corto plazo superan los activos corrientes. La prueba ácida es más exigente porque excluye inventarios.' },
    ],
  },
  {
    id: 'fin-margenes',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Márgenes de utilidad: bruto, operativo y neto',
    resumen: 'Cada margen muestra cuánto queda de cada venta después de distintos grupos de costos. Juntos explican dónde se gana o se pierde dinero.',
    secciones: [
      { titulo: 'Niveles', puntos: ['Margen bruto: (Ventas − Costo de ventas) ÷ Ventas', 'Margen operativo: utilidad antes de financieros e impuestos ÷ Ventas', 'Margen neto: utilidad neta ÷ Ventas'] },
      { titulo: 'Uso', texto: 'Compare los márgenes con períodos anteriores y con empresas del mismo sector para detectar problemas de precios o de costos.' },
    ],
  },
  {
    id: 'fin-capital-trabajo',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Capital de trabajo y ciclo de conversión de efectivo',
    resumen: 'El capital de trabajo es el dinero necesario para operar día a día. El ciclo de conversión indica cuántos días tarda ese dinero en volver a la caja.',
    secciones: [
      { titulo: 'Fórmula del ciclo', texto: 'Ciclo = Días de inventario + Días de cuentas por cobrar − Días de cuentas por pagar.' },
      { titulo: 'Cómo mejorarlo', puntos: ['Rotar el inventario más rápido', 'Cobrar antes', 'Negociar plazos de pago con proveedores'] },
    ],
  },
  {
    id: 'fin-interes',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Interés simple vs. interés compuesto',
    resumen: 'En el interés simple, los intereses se calculan siempre sobre el capital inicial. En el compuesto, los intereses generan nuevos intereses.',
    secciones: [
      { titulo: 'Fórmulas', puntos: ['Simple: M = C × (1 + i × n)', 'Compuesto: M = C × (1 + i)^n'] },
      { titulo: 'Por qué importa', texto: 'Con el mismo porcentaje, el compuesto crece mucho más en plazos largos. Esto aplica tanto a inversiones como a deudas que no se pagan a tiempo.' },
    ],
  },
  {
    id: 'fin-amortizacion',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Sistema de amortización francés',
    resumen: 'En el sistema francés la cuota es fija, pero al principio se paga más interés y al final más capital.',
    secciones: [
      { titulo: 'Cómo funciona', texto: 'Cada mes el interés se calcula sobre el saldo pendiente. La diferencia entre la cuota y el interés es la parte que reduce la deuda.' },
      { titulo: 'Para revisar', puntos: ['Tasa efectiva anual y tasa mensual equivalente', 'Costo total del préstamo', 'Efecto de pagos anticipados sobre el interés'] },
    ],
  },
  {
    id: 'fin-apalancamiento',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Apalancamiento financiero y endeudamiento',
    resumen: 'Usar deuda puede aumentar la rentabilidad para los socios, pero también aumenta el riesgo si los ingresos caen.',
    secciones: [
      { titulo: 'Indicador básico', texto: 'Endeudamiento = Pasivo total ÷ Patrimonio. Cuanto mayor es el indicador, mayor es la dependencia de acreedores.' },
      { titulo: 'Riesgo', texto: 'Si el costo de la deuda supera la rentabilidad de los activos, el apalancamiento destruye valor para los socios.' },
    ],
  },
  {
    id: 'fin-roe',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'ROE y ROA: rentabilidad sobre patrimonio y activos',
    resumen: 'El ROA mide qué tan bien usa la empresa sus activos. El ROE mide el retorno que obtienen los socios sobre su inversión.',
    secciones: [
      { titulo: 'Fórmulas', puntos: ['ROA = Utilidad neta ÷ Activos totales', 'ROE = Utilidad neta ÷ Patrimonio'] },
      { titulo: 'Lectura conjunta', texto: 'Si el ROE es mucho mayor que el ROA, la diferencia suele explicarse por el uso de deuda.' },
    ],
  },
  {
    id: 'fin-presupuesto',
    categoria: CATEGORIAS.FINANZAS,
    titulo: 'Presupuesto maestro: planear antes de gastar',
    resumen: 'El presupuesto convierte los objetivos en cifras concretas de ventas, costos y caja. Permite comparar lo planificado con lo real y corregir a tiempo.',
    secciones: [
      { titulo: 'Partes del presupuesto', puntos: ['Presupuesto de ventas', 'Presupuesto de compras y producción', 'Presupuesto de gastos y de caja', 'Estados financieros proyectados'] },
      { titulo: 'Control', texto: 'Revise las variaciones cada mes. Una variación explicada es información útil; una variación sin explicación es un riesgo.' },
    ],
  },
]

// Mezcla determinista (mismo orden para todos) usando una semilla fija.
function mezclar(lista, semilla) {
  let s = semilla >>> 0
  const aleatorio = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

const ORDEN = mezclar(LECCIONES, 6380).map((l, i) => ({
  ...l,
  imagen: IMAGENES[i % IMAGENES.length],
}))

const EPOCA_UTC = Date.UTC(2026, 0, 1)
const MS_DIA = 86400000

// Índice estable por día calendario local: cada día cambia de lección.
export function indiceDelDia(fecha = new Date()) {
  const utc = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
  const dias = Math.round((utc - EPOCA_UTC) / MS_DIA)
  const n = ORDEN.length
  return ((dias % n) + n) % n
}

export function obtenerLeccionDelDia(fecha = new Date()) {
  return ORDEN[indiceDelDia(fecha)]
}

export function obtenerLeccionPorId(id) {
  return ORDEN.find(l => l.id === id) || null
}

export function totalLecciones() {
  return ORDEN.length
}

// Convierte la lección estructurada en HTML para el visor.
export function leccionAHtml(leccion) {
  const partes = leccion.secciones.map(sec => {
    const titulo = `<h3>${sec.titulo}</h3>`
    const texto = sec.texto ? `<p>${sec.texto}</p>` : ''
    const puntos = sec.puntos
      ? `<ul>${sec.puntos.map(p => `<li>${p}</li>`).join('')}</ul>`
      : ''
    return titulo + texto + puntos
  })
  return `<h2>${leccion.titulo}</h2>${partes.join('')}`
}
