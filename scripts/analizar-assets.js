/**
 * GENAG IA — Etapa 6A: medición visual de los assets (UNA SOLA VEZ, en el navegador).
 *
 * No es código de la app: es una herramienta de desarrollo para
 * regenerar `avg` (color promedio) y `bbox` (caja del sujeto) en
 * public/packs-manifest.json sin dependencias nuevas.
 *
 * Cómo usarlo:
 * 1. Levantar la app (`npm run dev`) y abrirla en el navegador.
 * 2. En la consola del navegador, pegar este archivo completo y Enter.
 * 3. Procesar por tandas:  await __genagProcessRange(0, 250)
 *    await __genagProcessRange(250, 500)   … hasta cubrir el total.
 * 4. Descargar el manifiesto enriquecido:  __genagDownload()
 *    y reemplazar public/packs-manifest.json con el archivo bajado.
 *
 * Cada imagen se dibuja a 96x96 (una por vez, sin paralelismo) y se
 * leen esos píxeles: color promedio de los píxeles opacos y caja que
 * los contiene. Nada de esto corre en producción.
 */
(() => {
  const SIZE = 96
  const state = {
    items: null,
    results: {},
    errors: [],
    canvas: document.createElement('canvas'),
  }
  state.canvas.width = SIZE
  state.canvas.height = SIZE
  const ctx = state.canvas.getContext('2d', { willReadFrequently: true })

  async function loadItems() {
    if (state.items) return state.items
    const response = await fetch('packs-manifest.json')
    if (!response.ok) throw new Error(`manifiesto HTTP ${response.status}`)
    state.items = await response.json()
    return state.items
  }

  async function measure(url) {
    const img = new Image()
    img.src = url.startsWith('http') ? url : `/${url}`
    await img.decode()
    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.drawImage(img, 0, 0, SIZE, SIZE)
    const data = ctx.getImageData(0, 0, SIZE, SIZE).data
    let r = 0
    let g = 0
    let b = 0
    let count = 0
    let minX = SIZE
    let minY = SIZE
    let maxX = -1
    let maxY = -1
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = (y * SIZE + x) * 4
        if (data[i + 3] <= 12) continue
        r += data[i]
        g += data[i + 1]
        b += data[i + 2]
        count += 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (count === 0) return null
    const round3 = (v) => Math.round(v * 1000) / 1000
    const bbox =
      maxX >= 0 && (minX > 0 || minY > 0 || maxX < SIZE - 1 || maxY < SIZE - 1)
        ? [round3(minX / SIZE), round3(minY / SIZE), round3((maxX + 1) / SIZE), round3((maxY + 1) / SIZE)]
        : undefined
    return {
      avg: [Math.round(r / count), Math.round(g / count), Math.round(b / count)],
      ...(bbox ? { bbox } : {}),
    }
  }

  async function processRange(start, end) {
    const items = await loadItems()
    const stop = Math.min(end, items.length)
    for (let i = start; i < stop; i++) {
      const item = items[i]
      if (state.results[item.url]) continue
      try {
        const measured = await measure(item.url)
        if (measured) state.results[item.url] = measured
      } catch {
        state.errors.push(item.url)
      }
      if (i % 25 === 24) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    return {
      done: Object.keys(state.results).length,
      total: items.length,
      errors: state.errors.length,
      range: [start, stop],
    }
  }

  function download() {
    if (!state.items) throw new Error('Primero ejecutá __genagProcessRange')
    const enriched = state.items.map((item) => {
      const { avg: _a, bbox: _b, ...rest } = item
      return { ...rest, ...(state.results[item.url] ?? {}) }
    })
    const blob = new Blob([JSON.stringify(enriched)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'packs-manifest-enriched.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
    return {
      total: enriched.length,
      medidos: Object.keys(state.results).length,
      errores: state.errors.slice(0, 20),
    }
  }

  window.__genagProcessRange = processRange
  window.__genagDownload = download
  window.__genagMetaState = state
  return 'Listo: await __genagProcessRange(0, 250) por tandas, después __genagDownload()'
})()
