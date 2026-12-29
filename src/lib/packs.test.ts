import { describe, expect, it } from 'vitest'
import { friendlyPackItemName, type PackItem } from './packs'

const item = (values: Partial<PackItem> & Pick<PackItem, 'url' | 'name' | 'pack' | 'folder'>): PackItem => ({
  search: values.name,
  ...values,
})

describe('nombres visibles de los packs', () => {
  it('convierte elementos numerados en nombres con tema y número', () => {
    expect(friendlyPackItemName(item({
      url: 'packs/elementos/animales/png/animales_001.png',
      name: 'animales 001',
      pack: 'animales',
      folder: 'Elementos',
    }))).toBe('Animales · Elemento 001')
  })

  it('distingue fondos que comparten el nombre original', () => {
    expect(friendlyPackItemName(item({
      url: 'packs/fondos/fondos-100/01_Geometricos/001_original.jpg',
      name: 'original',
      pack: 'fondos-100',
      folder: 'Fondos',
    }))).toBe('Geometricos · Diseño 001')
  })

  it('conserva los nombres descriptivos y mejora su presentación', () => {
    expect(friendlyPackItemName(item({
      url: 'packs/elementos/delicados-vol2/animales/011_gato_dormido.png',
      name: 'gato dormido',
      pack: 'delicados-vol2',
      folder: 'Elementos',
    }))).toBe('Gato Dormido')
  })

  it('identifica borde y máscara de los marcos', () => {
    expect(friendlyPackItemName(item({
      url: 'packs/marcos/collage-marcos/botanico/f061/borde.svg',
      name: 'f061 borde',
      pack: 'collage-marcos',
      folder: 'Marcos',
    }))).toBe('Botanico · Marco 061 · Borde')
  })
})
