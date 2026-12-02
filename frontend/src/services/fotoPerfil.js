// Fotos de perfil: validación y recorte a un cuadrado JPEG antes de subir al bucket "avatars"

export const MAX_FOTO_MB = 5
const LADO_FOTO = 256

/** Mensaje de error si el archivo no sirve como foto; null si está bien. */
export function errorFoto(file) {
  if (!file.type.startsWith('image/')) return 'Elegí un archivo de imagen (JPG, PNG o WebP).'
  if (file.size > MAX_FOTO_MB * 1024 * 1024) return `La imagen supera los ${MAX_FOTO_MB} MB.`
  return null
}

/** Recorta al centro y reduce a un cuadrado JPEG. */
export function prepararFoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const lado = Math.min(img.width, img.height)
      const canvas = document.createElement('canvas')
      canvas.width = LADO_FOTO
      canvas.height = LADO_FOTO
      canvas.getContext('2d').drawImage(
        img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO
      )
      URL.revokeObjectURL(url)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen'))), 'image/jpeg', 0.88)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('El archivo no es una imagen válida')) }
    img.src = url
  })
}
