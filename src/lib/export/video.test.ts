import { describe, expect, it } from 'vitest'
import { defaultVideoQuality, VIDEO_MAX_SIDE, VIDEO_QUALITY_LABELS, videoSupport } from './video'

describe('video', () => {
  it('sin navegador no hay grabación y la calidad por defecto es la media', () => {
    // En las pruebas no existe MediaRecorder: es el caso "navegador viejo".
    expect(videoSupport()).toBeNull()
    expect(defaultVideoQuality()).toBe('media')
  })

  it('cada calidad tiene su tamaño máximo y el liviano es el más chico', () => {
    for (const item of VIDEO_QUALITY_LABELS) {
      expect(VIDEO_MAX_SIDE[item.id]).toBeGreaterThan(0)
    }
    expect(VIDEO_MAX_SIDE.liviana).toBeLessThan(VIDEO_MAX_SIDE.media)
    expect(VIDEO_MAX_SIDE.media).toBeLessThan(VIDEO_MAX_SIDE.alta)
  })
})
