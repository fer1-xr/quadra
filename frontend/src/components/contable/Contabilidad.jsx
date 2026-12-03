import React from 'react'
import { ContableProvider, useContable } from './ContableContext'
import ErrorBoundary from '../ErrorBoundary'
import { soloIrp } from '../../services/irp'
import RegistroFiscal from './Comprobantes'
import AsientosManuales from './AsientosManuales'
import NotasCredito from './NotasCredito'
import Retenciones from './Retenciones'
import Recibos from './Recibos'
import { LibroDiario, LibroMayor } from './Libros'
import Personas from './Personas'
import PlanCuentas from './PlanCuentas'
import { Timbrados, Dependientes } from './Catastros'
import { ActivosFijos, RevaluoDepreciacion, BienesRegistro } from './ActivosFijos'
import { LibroInventario, EstadosContables, LibroIngresosEgresos } from './Informes'
import InformeLibro from './InformeLibro'
import LibrosRubricados from './LibrosRubricados'
import FacturasPendientes from './FacturasPendientes'
import ResumenIVA from './ResumenIVA'
import ResumenIRP from './ResumenIRP'
import {
  InfRetenciones, InfIngresosEgresos, InfActivos, InfRecibos, InfTimbrados, InfNumeracion, InfUsuarios, InfAuditoria, InfRG55, InfRevision
} from './InformesVarios'
import { FlujoEfectivo, FlujoEfectivoNic7, IndicesFinancieros, PuntoEquilibrio } from './InformesFinancieros'
import ImportarExportar from './ImportarExportar'
import Formulario145 from './Formulario145'
import { BalanceSumasSaldos, BalanceRG49, Anexo5Notas } from './Balances'
import '../../styles/Contabilidad.css'
import '../../styles/InformesClasico.css'

/** vistas del sistema contable: id → { título, grupo } */
export const VISTAS_CONTABLES = {
  'ct-libro-compras': { titulo: 'Libro Compras', grupo: 'Movimientos' },
  'ct-libro-ventas': { titulo: 'Libro Ventas', grupo: 'Movimientos' },
  'ct-asientos': { titulo: 'Asientos Manuales', grupo: 'Movimientos' },
  'ct-ingresos-egresos': { titulo: 'Libro de Ingresos y Egresos', grupo: 'Movimientos' },
  'ct-inf-compras': { titulo: 'Informe Libro Compras', grupo: 'Informes · Libros' },
  'ct-inf-ventas': { titulo: 'Informe Libro Ventas', grupo: 'Informes · Libros' },
  'ct-pend-pago': { titulo: 'Facturas pendientes de pago', grupo: 'Informes · Documentos' },
  'ct-pend-cobro': { titulo: 'Facturas pendientes de cobro', grupo: 'Informes · Documentos' },
  'ct-resumen-iva': { titulo: 'Resumen general de IVA', grupo: 'Informes · Auxiliares' },
  'ct-resumen-irp': { titulo: 'Resumen de IRP · Servicios personales', grupo: 'Informes · Auxiliares' },
  'ct-resumen-rgc': { titulo: 'Resumen de IRP · Ganancia de capital', grupo: 'Informes · Auxiliares' },
  'ct-inf-retenciones': { titulo: 'Retenciones de IVA', grupo: 'Informes' },
  'ct-inf-ing-egr': { titulo: 'Resumen de ingresos y egresos', grupo: 'Informes' },
  'ct-inf-activos': { titulo: 'Bienes del activo fijo', grupo: 'Informes' },
  'ct-inf-recibo-cobro': { titulo: 'Recibos de cobro', grupo: 'Informes · Recibos' },
  'ct-inf-recibo-pago': { titulo: 'Recibos de pago', grupo: 'Informes · Recibos' },
  'ct-inf-timbrados': { titulo: 'Timbrados · vigencia y uso', grupo: 'Informes · Timbrados' },
  'ct-inf-numeracion': { titulo: 'Control de numeración', grupo: 'Informes · Timbrados' },
  'ct-inf-usuarios': { titulo: 'Movimientos por usuarios', grupo: 'Informes' },
  'ct-inf-auditoria': { titulo: 'Auditoría de movimientos', grupo: 'Informes' },
  'ct-rg55-venta': { titulo: 'RG 55/2020 · Ventas e ingresos', grupo: 'Informes · RG 55/2020' },
  'ct-rg55-compra': { titulo: 'RG 55/2020 · Compras y egresos', grupo: 'Informes · RG 55/2020' },
  'ct-nc-compra': { titulo: 'Notas de crédito por compra', grupo: 'Movimientos' },
  'ct-nc-venta': { titulo: 'Notas de crédito por venta', grupo: 'Movimientos' },
  'ct-nd-compra': { titulo: 'Notas de débito por compra', grupo: 'Movimientos' },
  'ct-nd-venta': { titulo: 'Notas de débito por venta', grupo: 'Movimientos' },
  'ct-revision': { titulo: 'Revisión de documentos', grupo: 'Informes · Auxiliares' },
  'ct-f145': { titulo: 'Formulario 145 · planilla rectificativa', grupo: 'Informes' },
  'ct-recibo-cobro': { titulo: 'Recibos de cobro', grupo: 'Movimientos' },
  'ct-recibo-pago': { titulo: 'Recibos de pago', grupo: 'Movimientos' },
  'ct-ret-emitida': { titulo: 'Retenciones IVA emitidas', grupo: 'Movimientos' },
  'ct-ret-recibida': { titulo: 'Retenciones IVA recibidas', grupo: 'Movimientos' },
  'ct-activos': { titulo: 'Bienes del activo fijo', grupo: 'Catastros' },
  'ct-revaluo': { titulo: 'Cuadro de depreciación', grupo: 'Catastros' },
  'ct-bienes': { titulo: 'Bienes de activo fijo', grupo: 'Catastros' },
  'ct-dependientes': { titulo: 'Dependientes', grupo: 'Catastros' },
  'ct-personas': { titulo: 'Personas', grupo: 'Catastros' },
  'ct-plan': { titulo: 'Plan de cuentas', grupo: 'Catastros' },
  'ct-timbrados': { titulo: 'Timbrados', grupo: 'Catastros' },
  'ct-diario': { titulo: 'Libro Diario', grupo: 'Informes · Libros' },
  'ct-mayor': { titulo: 'Libro Mayor', grupo: 'Informes · Libros' },
  'ct-inventario': { titulo: 'Libro Inventario y Balances', grupo: 'Informes · Libros' },
  'ct-rubricas': { titulo: 'Libros rubricados', grupo: 'Informes · Libros' },
  'ct-balance': { titulo: 'Balance General', grupo: 'Informes · Auxiliares' },
  'ct-resultados': { titulo: 'Estado de Resultados', grupo: 'Informes · Auxiliares' },
  'ct-bal-sumas': { titulo: 'Balance de Sumas y Saldos', grupo: 'Informes · Balance General' },
  'ct-bal-49': { titulo: 'Balance Resolución 49/14', grupo: 'Informes · Balance General' },
  'ct-bal-5': { titulo: 'Balance 49/14 a 5 años', grupo: 'Informes · Balance General' },
  'ct-anexo5': { titulo: 'Anexo 5 · Notas a los estados contables', grupo: 'Informes · Balance General' },
  'ct-flujo-efectivo': { titulo: 'Estado de flujo de efectivo', grupo: 'Informes · Balance General' },
  'ct-flujo-nic7': { titulo: 'Estado de flujos de efectivo NIC 7', grupo: 'Informes · Balance General' },
  'ct-fin-rentabilidad': { titulo: 'Índices de rentabilidad', grupo: 'Informes · Financieros' },
  'ct-fin-liquidez': { titulo: 'Liquidez y endeudamiento', grupo: 'Informes · Financieros' },
  'ct-fin-actividad': { titulo: 'Actividad y ciclo de efectivo', grupo: 'Informes · Financieros' },
  'ct-fin-equilibrio': { titulo: 'Punto de equilibrio', grupo: 'Informes · Financieros' },
  'ct-importar': { titulo: 'Importar', grupo: 'Importar-Exportar' },
  'ct-exportar': { titulo: 'Exportar', grupo: 'Importar-Exportar' }
}

function Vista({ vista }) {
  const { contribuyente } = useContable()
  const irp = soloIrp(contribuyente)
  switch (vista) {
    case 'ct-libro-compras':
      return <RegistroFiscal key={vista} libro titulo={irp ? 'Egresos' : 'Libro Compras'} lede="Facturas, notas de débito y notas de crédito de tus proveedores, con el crédito fiscal liquidado. Cada carga genera su asiento en el Diario." tipos={['compra', 'nd-compra', 'nc-compra']} />
    case 'ct-libro-ventas':
      return <RegistroFiscal key={vista} libro titulo={irp ? 'Ingresos' : 'Libro Ventas'} lede="Facturas, notas de débito y notas de crédito emitidas a tus clientes, con el débito fiscal liquidado. Cada carga genera su asiento en el Diario." tipos={['venta', 'nd-venta', 'nc-venta']} />
    case 'ct-nc-compra':
      return <NotasCredito key={vista} tipo="nc-compra" />
    case 'ct-nc-venta':
      return <NotasCredito key={vista} tipo="nc-venta" />
    case 'ct-nd-compra':
      return <RegistroFiscal key={vista} titulo="Notas de débito por compra" lede="Notas de débito de tus proveedores: aumentan la deuda y el crédito fiscal del período." tipos={['nd-compra']} />
    case 'ct-nd-venta':
      return <RegistroFiscal key={vista} titulo="Notas de débito por venta" lede="Notas de débito emitidas a tus clientes, con su timbrado de nota de débito y el débito fiscal del período." tipos={['nd-venta']} />
    case 'ct-recibo-cobro':
    case 'ct-recibo-pago':
      return <Recibos key={vista} tipo={vista.slice(3)} />
    case 'ct-ret-emitida':
    case 'ct-ret-recibida':
      return <Retenciones key={vista} tipo={vista.slice(3)} />
    case 'ct-asientos': return <AsientosManuales />
    case 'ct-ingresos-egresos': return <LibroIngresosEgresos />
    case 'ct-inf-compras': return <InformeLibro key={vista} lado="compra" />
    case 'ct-inf-ventas': return <InformeLibro key={vista} lado="venta" />
    case 'ct-pend-pago': return <FacturasPendientes key={vista} lado="compra" />
    case 'ct-pend-cobro': return <FacturasPendientes key={vista} lado="venta" />
    case 'ct-resumen-iva': return <ResumenIVA />
    case 'ct-resumen-irp': return <ResumenIRP key={vista} tipo="rsp" />
    case 'ct-resumen-rgc': return <ResumenIRP key={vista} tipo="rgc" />
    case 'ct-inf-retenciones': return <InfRetenciones />
    case 'ct-inf-ing-egr': return <InfIngresosEgresos />
    case 'ct-inf-activos': return <InfActivos />
    case 'ct-inf-recibo-cobro': return <InfRecibos key={vista} tipo="recibo-cobro" />
    case 'ct-inf-recibo-pago': return <InfRecibos key={vista} tipo="recibo-pago" />
    case 'ct-inf-timbrados': return <InfTimbrados />
    case 'ct-inf-numeracion': return <InfNumeracion />
    case 'ct-inf-usuarios': return <InfUsuarios />
    case 'ct-inf-auditoria': return <InfAuditoria />
    case 'ct-revision': return <InfRevision />
    case 'ct-f145': return <Formulario145 key={vista} />
    case 'ct-rg55-venta': return <InfRG55 key={vista} lado="venta" />
    case 'ct-rg55-compra': return <InfRG55 key={vista} lado="compra" />
    case 'ct-diario': return <LibroDiario />
    case 'ct-mayor': return <LibroMayor />
    case 'ct-activos': return <ActivosFijos />
    case 'ct-revaluo': return <RevaluoDepreciacion />
    case 'ct-bienes': return <BienesRegistro />
    case 'ct-dependientes': return <Dependientes />
    case 'ct-personas': return <Personas />
    case 'ct-plan': return <PlanCuentas />
    case 'ct-timbrados': return <Timbrados />
    case 'ct-inventario': return <LibroInventario />
    case 'ct-rubricas': return <LibrosRubricados />
    case 'ct-balance': return <EstadosContables key={vista} tipo="balance" />
    case 'ct-resultados': return <EstadosContables key={vista} tipo="resultados" />
    case 'ct-bal-sumas': return <BalanceSumasSaldos />
    case 'ct-bal-49': return <BalanceRG49 key={vista} />
    case 'ct-bal-5': return <BalanceRG49 key={vista} multi />
    case 'ct-anexo5': return <Anexo5Notas />
    case 'ct-flujo-efectivo': return <FlujoEfectivo />
    case 'ct-flujo-nic7': return <FlujoEfectivoNic7 />
    case 'ct-fin-rentabilidad':
    case 'ct-fin-liquidez':
    case 'ct-fin-actividad':
      return <IndicesFinancieros key={vista} tipo={vista.slice(7)} />
    case 'ct-fin-equilibrio': return <PuntoEquilibrio />
    case 'ct-importar':
    case 'ct-exportar':
      return <ImportarExportar key={vista} modo={vista.slice(3)} />
    default: return null
  }
}

export default function Contabilidad({ vista, contribuyente, onNavigate }) {
  return (
    <ContableProvider contribuyente={contribuyente} onNavigate={onNavigate}>
      <ErrorBoundary compacto resetKey={`${vista}-${contribuyente?.clienteId}`}>
        {/* los informes, con presentación de libro clásico sobre papel cuadriculado */}
        {String(VISTAS_CONTABLES[vista]?.grupo || '').startsWith('Informes')
          ? <div className="ct-clasico"><Vista vista={vista} /></div>
          : <Vista vista={vista} />}
      </ErrorBoundary>
    </ContableProvider>
  )
}
