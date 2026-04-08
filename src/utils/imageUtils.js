/**
 * Split a horizontal strip image into equal-width data URLs.
 */
export function splitImageHorizontally(dataUrl, count) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const segW = Math.floor(img.width / count)
      const splits = []
      for (let i = 0; i < count; i += 1) {
        const canvas = document.createElement('canvas')
        canvas.width = segW
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, -segW * i, 0, img.width, img.height)
        splits.push(canvas.toDataURL('image/png'))
      }
      resolve(splits)
    }
    img.onerror = () => reject(new Error('Image load failed'))
    img.src = dataUrl
  })
}

/**
 * Convert a File to a data URL.
 */
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target.result)
    reader.onerror = () => reject(new Error('File read failed'))
    reader.readAsDataURL(file)
  })
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

export function extractPaletteFromDataUrl(dataUrl, count = 6) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const maxSide = 96
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0, width, height)

      const { data } = ctx.getImageData(0, 0, width, height)
      const buckets = new Map()

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3]
        if (alpha < 24) continue

        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        const max = Math.max(r, g, b)
        const min = Math.min(r, g, b)

        if (max < 18 || max - min < 6) continue

        const qr = Math.round(r / 24) * 24
        const qg = Math.round(g / 24) * 24
        const qb = Math.round(b / 24) * 24
        const key = `${qr},${qg},${qb}`
        const current = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 }
        current.count += 1
        current.r += r
        current.g += g
        current.b += b
        buckets.set(key, current)
      }

      const palette = [...buckets.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, Math.max(count * 2, count))
        .map((bucket) => ({
          count: bucket.count,
          r: Math.round(bucket.r / bucket.count),
          g: Math.round(bucket.g / bucket.count),
          b: Math.round(bucket.b / bucket.count),
        }))
        .filter((color, index, arr) => (
          arr.findIndex((candidate) =>
            Math.abs(candidate.r - color.r) +
            Math.abs(candidate.g - color.g) +
            Math.abs(candidate.b - color.b) < 42
          ) === index
        ))
        .slice(0, count)
        .map((color) => rgbToHex(color.r, color.g, color.b))

      resolve(palette)
    }

    img.onerror = () => reject(new Error('Palette extraction failed'))
    img.src = dataUrl
  })
}
