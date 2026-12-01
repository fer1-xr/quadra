// Casos de control de normativa, vencimientos y cálculos tributarios.
// Uso, desde frontend/:  node scripts/probar-normativa.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { valorVigente, jornalMinimo, FECHAS_SIFEN } from '../src/services/normativa.js'
import { vencimientoRuc, calendario, vencimientoSalarios, vencimientoLibroLaboral, vencimientoAguinaldo, feriados } from '../src/services/vencimientos.js'
import * as c from '../src/services/calculosTributarios.js'

let n = 0
const caso = (nombre, fn) => { fn(); n++; console.log('ok', nombre) }
const igual = assert.deepEqual

caso('valores por fecha', () => {
  igual(valorVigente('salarioMinimo', '2026-06-30'), 2899048)
  igual(valorVigente('salarioMinimo', '2026-07-01'), 3044000)
  igual(valorVigente('umbralCriptoUsd', '2025-12-31'), null)
  igual(jornalMinimo('2026-12-01'), 117077)
})

caso('retenciones del cuadro sinóptico', () => {
  igual(c.calcularRetencion('iva-designado', 2200000).retenido, 60000)
  igual(c.calcularRetencion('iva-exportador-10', 5500000).retenido, 350000)
  igual(c.calcularRetencion('iva-exportador-5', 5250000, { tasaIva: 5 }).retenido, 75000)
  igual(c.calcularRetencion('iva-estado', 11000000).retenido, 300000)
  igual(c.calcularRetencion('irp-inmueble', 150000000, { tasaIva: 0 }).retenido, 3600000)
  igual(c.calcularRetencion('iva-flete', 8000).retenido, 200)
})

caso('autofactura, con y sin absorción', () => {
  igual(c.calcularRetencion('ire-productor', 2070000).retenido, 62100)
  igual(c.calcularRetencion('ire-productor', 2070000).neto, 2007900)
  assert.ok(Math.abs(c.calcularRetencion('ire-productor', 100, { absorbe: true }).tasaAplicada - 0.030927835) < 1e-8)
  assert.ok(Math.abs(c.calcularRetencion('ire-acopiador', 100, { absorbe: true }).tasaAplicada - 0.015228426) < 1e-8)
})

caso('mínimo de 10 jornales para retener IVA', () => {
  igual(c.correspondeRetenerIva(1170769, '2026-12-01'), false)
  igual(c.correspondeRetenerIva(1170770, '2026-12-01'), true)
})

caso('IVA en venta de inmueble y de rodado', () => {
  igual(c.ivaVentaInmueble(150000000), { sinIva: 147783251, exento: 103448276, base: 44334975, iva: 2216749 })
  igual(c.ivaVentaRodado(120000000).iva, 3495146)
  igual(c.ivaVentaRodado(120000000, false).iva, 0)
})

caso('tope del 1 %', () => igual(c.topeUnoPorCiento(4800, [35, 180]), { suma: 215, tope: 48, deducible: 48, noDeducible: 167 }))

caso('anticipos, ejemplos de la RG 123/2022', () => {
  igual(c.anticiposIre({ actual: 180e6, anterior: 120e6, trasanterior: 0, retenciones: 20e6, saldoFavor: 2e6 }).cuota, 19500000)
  igual(c.anticiposIre({ actual: 100e6, anterior: 300e6, tresEjercicios: false, retenciones: 20e6, saldoFavor: 2e6 }).cuota, 19500000)
  igual(c.anticiposIre({ actual: 10e6, anterior: 10e6, trasanterior: 10e6 }).cuota, 0)
  igual(c.anticiposIre({ actual: 90e6, anterior: 90e6, trasanterior: 90e6, saldoFavor: 100e6 }).saldoRestante, 10e6)
})

caso('incobrable a los 36 meses', () => igual(c.incobrableDesde('2023-11-30'), '2026-11-30'))

caso('destino del resultado e IDU (curso Declaración Jurada IDU 2026)', () => {
  const r = c.destinoResultado({ resultado: 100e6, gnd: 30e6 })
  igual([r.ire, r.neta, r.legal, r.distribuible], [13e6, 87e6, 4350000, 82650000])
  const idu = c.calcularIdu(41325000, [{ parte: 0.3 }, { parte: 0.4, residente: false }, { parte: 0.3 }])
  igual(idu.filas.map((f) => f.idu), [991800, 2479500, 991800])
  igual(idu.idu, 4463100)
})

caso('ganadera: lo diferido no tributa ni se distribuye (curso Reservas 2026)', () => {
  const r = c.destinoResultado({ resultado: 1000e6, gnd: 250e6, diferido: 345e6 })
  igual([r.fiscal, r.ire, r.neta, r.legal, r.distribuible], [905e6, 90500000, 564500000, 28225000, 536275000])
})

caso('reserva legal con tope del 20 % del capital (curso Utilidades EAS 2026)', () => {
  igual(c.reservaLegal(80e6, 200e6, 38e6), 2e6)
  igual(c.reservaLegal(80e6, 200e6, 40e6), 0)
  igual(c.reservaLegal(-5e6, 200e6), 0)
})

caso('presunciones del IDU', () => {
  igual(c.presuncionesIdu({ saldoCaja: 100, faltanteCaja: 10 }), [])
  igual(c.presuncionesIdu({ saldoCaja: 100, faltanteCaja: 11, prestamosSocios: 5 }).map((p) => p.id), ['caja', 'prestamo'])
})

caso('IRP: sigue obligado bajo el umbral y cesa tras dos ejercicios', () => {
  igual(c.situacionIrp([{ anio: 2024, ingresos: 94e6 }, { anio: 2025, ingresos: 65e6 }], true), { liquida: true, cese: false })
  igual(c.situacionIrp([{ anio: 2024, ingresos: 70e6 }, { anio: 2025, ingresos: 65e6 }], true), { liquida: true, cese: true })
  igual(c.situacionIrp([{ anio: 2025, ingresos: 80e6 }], false), { liquida: false, cese: false })
})

caso('criptoactivos', () => {
  igual(c.informaCripto(5000, 2026), false)
  igual(c.informaCripto(5001, 2026), true)
  igual(c.informaCripto(9000, 2025), false)
})

caso('laboral', () => {
  igual(c.bonificacionFamiliar(2, 3044000, '2026-08-01'), 304400)
  igual(c.bonificacionFamiliar(2, 6088001, '2026-08-01'), 0)
  igual(c.valorHoras(2899049).extraDiurna, 18119)
  igual(c.aguinaldo([5e6, 5e6, 5e6, 5e6, 5e6, 5e6, 1.5e6]), 2625000)
  igual(c.multaReop(30, 4, '2026-02-01'), { jornales: 1, monto: 4 * 111502 })
  igual(c.multaReop(46, 1, '2026-02-01').jornales, 3)
  igual(c.multaLibroLaboral(31, '2026-12-01').jornales, 20)
  igual(c.COLUMNAS_RECIBO_REOP.length, 30)
})

caso('calendario perpetuo', () => {
  igual(vencimientoRuc('4538234-8', 2026, 12), '2026-12-15') // terminación 4
  igual(vencimientoRuc('80000000-1', 2026, 11, 'DJ'), '2026-11-09') // 7 de noviembre es sábado
  igual(vencimientoRuc('80000008', 2026, 1, 'DJI'), '2026-01-26') // 24 es sábado
  assert.ok(feriados(2026).has('2026-04-03')) // viernes santo
})

caso('calendario de un cliente', () => {
  const f = calendario({ ruc: '80000004-5', impuestos: ['iva', 'ire_general'], cripto: true }, 2027)
  const de = (cod) => f.filter((x) => x.codigo === cod)
  igual(de('211').length, 12)
  igual(de('955').length, 12)
  igual(de('955')[0].periodo, 'noviembre 2026')
  igual(de('700').map((x) => [x.fecha, x.periodo]), [['2027-04-15', 'ejercicio 2026']])
  igual(de('735').map((x) => x.fecha.slice(5, 7)), ['05', '07', '09', '11'])
  igual(de('954')[0].fecha, '2027-06-16')
  igual(de('959')[0].fecha, '2027-03-16')
  const s = calendario({ ruc: '1234560', impuestos: ['ire_simple', 'irp_rsp'] }, 2026)
  igual(s.map((x) => x.codigo), ['956', '701', '715', '736', '736', '736', '736'])
  const jun = calendario({ ruc: '80000004', impuestos: ['ire_general'], mesCierre: 6 }, 2026)
  igual(jun.filter((x) => x.codigo === '735').map((x) => x.fecha.slice(5, 7)), ['01', '03', '05', '11'])
  igual(jun.find((x) => x.codigo === '700').fecha.slice(0, 7), '2026-10')
})

caso('prórroga de un vencimiento, sin tocar los demás anticipos', () => {
  const c0 = { ruc: '80000004', impuestos: ['ire_general'] }
  const a = calendario(c0, 2027).filter((x) => x.codigo === '735')
  igual(new Set(a.map((x) => x.clave)).size, 4)
  const b = calendario(c0, 2027, { prorrogas: { [a[1].clave]: '2027-07-30' } }).filter((x) => x.codigo === '735')
  igual(b.map((x) => x.fecha), [a[0].fecha, '2027-07-30', a[2].fecha, a[3].fecha])
  igual(b[1].original, a[1].fecha)
})

caso('claves únicas con todo activado', () => {
  const f = calendario({ ruc: '80000004', impuestos: ['iva', 'ire_general', 'ire_simple', 'ire_resimple', 'irp'], retieneIva: true, retieneIdu: true, nomina: true, cripto: true, numeroPatronal: '11458' }, 2027)
  igual(new Set(f.map((x) => x.clave)).size, f.length)
  igual(f.filter((x) => x.codigo === 'REOP').length, 14)
  igual(f.find((x) => x.periodo === 'noviembre 2026' && x.codigo === 'REOP').fecha, '2027-01-18')
})

caso('MTESS', () => {
  igual(vencimientoSalarios('11458', 2025, 11), '2026-01-18')
  igual(vencimientoSalarios('11450', 2026, 7), '2026-09-10')
  igual(vencimientoLibroLaboral(2026), '2027-03-31')
  igual(vencimientoLibroLaboral(2025, [], '11450'), '2026-08-17')
  igual(vencimientoAguinaldo(2025), '2026-01-15')
})

caso('padrón RG 52/2026', () => {
  const g = JSON.parse(readFileSync(new URL('../src/services/gruposSifen52.json', import.meta.url)))
  igual(Object.keys(g), Object.keys(FECHAS_SIFEN))
  igual(Object.values(g).flat().length, 3000)
})

console.log(`\n${n} casos correctos`)
