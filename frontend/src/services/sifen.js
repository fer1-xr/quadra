/**
 * Factura electrónica completa: por CDC (el backend consulta SIFEN) o por el XML del proveedor.
 * Devuelve { data } o { error: { codigo, message } }; nunca lanza.
 */
import axios from 'axios'
import { API_BASE_URL, authHeaders } from './api'

const pedir = async (ruta, cuerpo) => {
  try {
    const headers = await authHeaders()
    const r = await axios.post(`${API_BASE_URL}/api/sifen/${ruta}`, cuerpo, { headers, timeout: 45000 })
    return { data: r.data.data }
  } catch (err) {
    const d = err.response?.data
    return { error: { codigo: d?.codigo || 'CONEXION', message: d?.message || 'No se pudo conectar con el servidor. Completá el resto a mano o cargá el XML.' } }
  }
}

export const consultarSifen = (cdc, clienteId, lado) => pedir('consultar', { cdc, clienteId, lado })
export const leerXmlSifen = (xml, clienteId, lado) => pedir('leer-xml', { xml, clienteId, lado })
