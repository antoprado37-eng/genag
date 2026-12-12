import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { parseTemplateZip } from './templatesZip'

describe('importar ZIP de plantillas', () => {
  it('se queda solo con los JSON que son diseños válidos', async () => {
    const zip = new JSZip()
    zip.file(
      'uno.json',
      JSON.stringify({
        version: 1,
        id: 'd1',
        name: 'Uno',
        pages: [{ id: 'p1', width: 1080, height: 1080, background: '#ffffff', nodes: [] }],
      }),
    )
    zip.file('dos.json', 'esto no es un diseño')
    zip.file('foto.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
    zip.folder('sub')!.file(
      'tres.json',
      JSON.stringify({
        version: 1,
        id: 'd3',
        name: 'Tres',
        pages: [{ id: 'p3', width: 500, height: 700, background: '#000000', nodes: [] }],
      }),
    )

    const data = await zip.generateAsync({ type: 'uint8array' })
    const imports = await parseTemplateZip(data)

    expect(imports.map((item) => item.doc.name)).toEqual(['Tres', 'Uno'])
    expect(imports[1]!.fileName).toBe('uno.json')
  })

  it('devuelve vacío si el ZIP no tiene plantillas', async () => {
    const zip = new JSZip()
    zip.file('nota.txt', 'hola')
    const data = await zip.generateAsync({ type: 'uint8array' })
    expect(await parseTemplateZip(data)).toEqual([])
  })
})
