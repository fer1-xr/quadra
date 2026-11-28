/**
 * Tipos de activo del registro de bienes (clientes de IVA, IRP, IRP-RSP e IRP-RGC),
 * según la clasificación del art. 31 del Anexo al Decreto 3182/2019 en la redacción
 * del Decreto 6105/2021. Los bienes que también usa el cuadro de IRE salen de
 * CLASES_AVU; los envases, los activos biológicos y los intangibles son solo de acá.
 */
import { CATEGORIAS_ACTIVO, CLASES_AVU, cuadroActivoAnios, inicioDepreciacion } from './contabilidad'
import { impuestosActivos } from './informes'

export const URL_DECRETO_6105 = 'https://impuestospy.com/impuestos/decreto-n6-105-2021'

const CHAPA = 'Chapa o chasis'
const SERIE = 'N.º de serie'
const MATRICULA = 'Matrícula'
const FINCA = 'Finca o cta. cte. catastral'

/** grupos en el orden del decreto; `inciso` toma los bienes de CLASES_AVU que empiezan con él */
export const GRUPOS_ACTIVO = [
  { id: 'a', inciso: '1.a.', label: 'Bienes muebles, útiles y enseres', ident: 'Identificación', ej: 'p. ej. Juego de escritorio' },
  { id: 'b', inciso: '1.b.', label: 'Maquinarias, herramientas y equipos', ident: SERIE, ej: 'p. ej. Tractor John Deere 5075E' },
  { id: 'c', inciso: '1.c.', label: 'Transporte terrestre', ident: CHAPA, ej: 'p. ej. Toyota Hilux 2024' },
  { id: 'd', inciso: '1.d.', label: 'Transporte aéreo', ident: MATRICULA, ej: 'p. ej. Cessna 172' },
  { id: 'e', inciso: '1.e.', label: 'Transporte fluvial', ident: MATRICULA, ej: 'p. ej. Lancha a motor' },
  { id: 'f', inciso: '1.f.', label: 'Transporte ferroviario', ident: SERIE, ej: 'p. ej. Vagón de carga' },
  { id: 'g', inciso: '1.g.', label: 'Construcciones y mejoras', ident: FINCA, ej: 'p. ej. Casa en Lambaré' },
  { id: 'animales', label: 'Activos biológicos · Animales', ident: 'Marca o señal', ej: 'p. ej. 20 vacas lecheras Holando' },
  { id: 'plantaciones', label: 'Activos biológicos · Plantaciones', ident: FINCA, ej: 'p. ej. 5 ha de yerba mate' },
  { id: 'intangibles', label: 'Bienes intangibles', ident: 'N.º de registro', ej: 'p. ej. Marca registrada' },
  // el decreto los excluye de la depreciación, pero igual se registran
  { id: 'terrenos', label: 'Terrenos', ident: FINCA, ej: 'p. ej. Lote 12, manzana B, Luque' }
]

const animal = (id, inciso, label) => ({ id, grupo: 'animales', inciso, label, vida: 4, residual: 0.2, categoria: 'biologicos', cuenta: '' })
const planta = (id, inciso, label, vida) => ({ id, grupo: 'plantaciones', inciso, label, vida, residual: 0, categoria: 'biologicos', cuenta: '' })
const intangible = (id, label, cuenta) => ({ id, grupo: 'intangibles', inciso: 'Intangibles', label, vida: 5, residual: 0, categoria: 'intangibles', cuenta })

const PROPIOS = [
  { id: 'envases', grupo: 'a', inciso: '1.a.V', label: 'Envases retornables', vida: 3, residual: 0.1, categoria: 'muebles', cuenta: '1.2.03.05' },
  animal('animales_trabajo', 'Biol. a.I', 'Animales de trabajo (bueyes y equinos)'),
  animal('vacuno_hembra', 'Biol. a.II', 'Ganado vacuno hembra para cría y producción de leche'),
  animal('vacuno_macho', 'Biol. a.III', 'Ganado vacuno macho para reproducción'),
  animal('equino_hembra', 'Biol. a.IV', 'Ganado equino hembra para cría'),
  animal('equino_macho', 'Biol. a.V', 'Ganado equino macho para reproducción'),
  animal('ovino', 'Biol. a.VI', 'Ganado ovino para producción de lana'),
  animal('caprino', 'Biol. a.VII', 'Ganado caprino para producción de leche'),
  animal('bufalino_hembra', 'Biol. a.VIII', 'Ganado bufalino hembra para cría y producción de leche'),
  animal('bufalino_macho', 'Biol. a.IX', 'Ganado bufalino macho para reproducción'),
  planta('cana', 'Biol. b.I', 'Caña de azúcar', 5),
  planta('frutales', 'Biol. b.II', 'Frutales', 10),
  planta('yerba', 'Biol. b.III', 'Yerba mate', 10),
  planta('pasturas', 'Biol. b.IV', 'Pasturas implantadas', 10),
  planta('plantaciones_otras', 'Biol. b.V', 'Otras plantaciones productivas por varios ejercicios', 5),
  intangible('marcas', 'Marcas', '1.2.04.02'),
  intangible('patentes', 'Patentes', '1.2.04.02'),
  intangible('licencias', 'Licencias', '1.2.04.01'),
  intangible('intangibles_otros', 'Otros intangibles', '1.2.04.02')
]

const ORDEN_B = ['maquinarias', 'herramientas', 'informatica']

export const TIPOS_ACTIVO = GRUPOS_ACTIVO.flatMap((g) => {
  const comunes = CLASES_AVU
    .filter((c) => (g.inciso ? c.inciso.startsWith(g.inciso) : c.grupo === g.id))
    .map((c) => ({ ...c, grupo: g.id, categoria: c.grupo, cuenta: CATEGORIAS_ACTIVO.find((x) => x.id === c.grupo).cuenta }))
  if (g.id === 'b') comunes.sort((x, y) => ORDEN_B.indexOf(x.id) - ORDEN_B.indexOf(y.id))
  return [...comunes, ...PROPIOS.filter((c) => c.grupo === g.id)]
})

// tipos del registro anterior → tipo del decreto
const ANTERIORES = {
  inmueble: 'construcciones', terreno: 'terrenos', auto: 'vehiculos', moto: 'motos', camion: 'vehiculos',
  maquinaria: 'maquinarias', muebles: 'muebles_general', informatica: 'informatica', otro: 'herramientas'
}

const porId = new Map(TIPOS_ACTIVO.map((t) => [t.id, t]))

/** tipo del decreto del bien; los cargados antes lo toman de su tipo o su categoría */
export const tipoActivoDe = (a) =>
  porId.get(a?.claseAvu) ||
  porId.get(ANTERIORES[a?.tipoBien]) ||
  porId.get(CATEGORIAS_ACTIVO.find((c) => c.id === a?.categoria)?.clase) ||
  porId.get('herramientas')

export const grupoActivo = (id) => GRUPOS_ACTIVO.find((g) => g.id === id)

/** vida útil y residual del bien: los propios si ya tiene tipo del decreto, si no los del tipo */
export const vidaYResidual = (a) => {
  const t = tipoActivoDe(a)
  const propio = a?.claseAvu === t.id
  const num = (v, def) => (propio && v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : def)
  return { vida: num(a?.vidaUtil, t.vida), residual: num(a?.residualPct, t.residual) }
}

/**
 * Depreciación del bien con el mismo cálculo del cuadro de IRE (cuadroActivoAnios, RG 77/20).
 *   fila   = situación al cierre de `ejercicio` (null si todavía no existía o ya estaba de baja)
 *   valor  = valor neto al 31/12; 0 si se dio de baja hasta ese ejercicio, null si es posterior
 *   filas  = año por año hasta el fin de la vida útil (los posteriores a `ejercicio` son proyección)
 */
export const depreciacionDe = (a, ejercicio) => {
  const { vida, residual } = vidaYResidual(a)
  const bien = { ...a, claseAvu: tipoActivoDe(a).id, vidaUtil: vida, residualPct: residual }
  const fin = inicioDepreciacion(bien) + vida - 1
  const todas = cuadroActivoAnios(bien, Math.max(ejercicio, vida ? fin : 0))
  const hasta = todas.filter((f) => f.anio <= ejercicio)
  const ultima = hasta[hasta.length - 1] || null
  const fila = ultima?.anio === ejercicio ? ultima : null
  const enBaja = Boolean(a.fechaBaja) && Number(a.fechaBaja.slice(0, 4)) <= ejercicio
  return {
    vida,
    residualPct: residual,
    fila,
    ultima,
    enBaja,
    valor: ultima ? (enBaja ? 0 : ultima.neto) : null,
    filas: todas.filter((f) => (vida && f.anio <= fin) || f.anio === ejercicio || f.baja || f.conRevaluo)
  }
}

const IMPUESTOS_REGISTRO = new Set(['iva', 'irp', 'irp_rsp', 'irp_rgc'])

/**
 * true si al contribuyente le corresponde el registro simple de bienes: lo que liquida
 * es solo IVA, IRP (cualquier modalidad) o ganancia de capital. Con IRE lleva Revalúo & Depreciación.
 */
export const llevaRegistroBienes = (contribuyente) => {
  const imps = impuestosActivos(contribuyente)
  return imps.length > 0 && imps.every((id) => IMPUESTOS_REGISTRO.has(id))
}
