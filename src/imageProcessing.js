const MAX_SIDE = 1920
const MAX_BYTES = 5 * 1024 * 1024

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('encode'))
    }, type, quality)
  })
}

async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      try { return await createImageBitmap(file) } catch { /* use image element fallback */ }
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = objectUrl
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function prepareUploadImage(file) {
  const image = await decodeImage(file)
  const originalWidth = image.width
  const originalHeight = image.height
  if (!originalWidth || !originalHeight) throw new Error('invalid-image')

  const scale = Math.min(1, MAX_SIDE / Math.max(originalWidth, originalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(originalWidth * scale))
  canvas.height = Math.max(1, Math.round(originalHeight * scale))
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('canvas')
  context.fillStyle = '#0B0D12'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close?.()

  let blob = await canvasBlob(canvas, 'image/webp', 0.85)
  if (blob.type !== 'image/webp') blob = await canvasBlob(canvas, 'image/jpeg', 0.85)
  if (!['image/webp', 'image/jpeg'].includes(blob.type)) throw new Error('format')

  if (blob.size > MAX_BYTES) {
    const mimeType = blob.type
    for (const quality of [0.75, 0.65, 0.55, 0.45, 0.35]) {
      blob = await canvasBlob(canvas, mimeType, quality)
      if (blob.size <= MAX_BYTES) break
    }
  }
  if (blob.size > MAX_BYTES) throw new Error('too-large')

  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    extension: blob.type === 'image/webp' ? 'webp' : 'jpg',
  }
}
