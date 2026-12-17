import { describe, expect, it } from 'vitest'
import { buildPlannerContext, type PlannerContextData } from './context'
import { buildPlannerMessages } from './prompt'
import { matchRecipe } from './recipes'

describe('recetas por categoría (Etapa 4B)', () => {
  it('detecta la categoría desde el pedido en lenguaje natural', () => {
    expect(matchRecipe('quiero una invitación de boda con flores')?.id).toBe('invitacion')
    expect(matchRecipe('un menú elegante para mi restaurante')?.id).toBe('menu-lista')
    expect(matchRecipe('un flyer gamer para un torneo de fútbol')?.id).toBe('flyer-evento')
    expect(matchRecipe('un logo para mi clan de esports')?.id).toBe('logo')
    expect(matchRecipe('una miniatura de youtube bien llamativa')?.id).toBe('portada')
    expect(matchRecipe('armar mi curriculum vitae')?.id).toBe('cv')
    expect(matchRecipe('un catálogo de productos de mi tienda')?.id).toBe('catalogo')
    expect(matchRecipe('una infografía de pasos para aprender')?.id).toBe('infografia-pasos')
  })

  it('sin palabras de categoría no fuerza ninguna receta', () => {
    expect(matchRecipe('hola, quiero un diseño lindo')).toBeUndefined()
    expect(matchRecipe('')).toBeUndefined()
  })

  it('el contexto adjunta la receta que matchea el pedido', async () => {
    const ctx = await buildPlannerContext({
      query: 'una invitación de boda',
      loadItems: async () => [],
    })
    expect(ctx.recipe?.id).toBe('invitacion')
    const plain = await buildPlannerContext({
      query: 'algo lindo',
      loadItems: async () => [],
    })
    expect(plain.recipe).toBeUndefined()
  })

  it('el prompt inyecta la receta con sus proporciones', () => {
    const recipe = matchRecipe('una invitación de boda')
    const context: PlannerContextData = {
      presetId: 'invite',
      presetLabel: 'Invitación',
      presetWidth: 1500,
      presetHeight: 2100,
      assets: [],
      animationIds: ['fade'],
      fontRoles: [{ role: 'display', font: 'Anton (títulos fuertes)' }],
      recipe,
    }
    const system = buildPlannerMessages('una invitación de boda', context)[0]!.content
    expect(system).toContain('RECETA POR CATEGORÍA')
    expect(system).toContain('Invitación')
    expect(system).toContain('y≈0.22')
  })

  it('sin receta el prompt no incluye el bloque de categoría', () => {
    const context: PlannerContextData = {
      presetId: 'ig-post',
      presetLabel: 'Publicación de Instagram',
      presetWidth: 1080,
      presetHeight: 1080,
      assets: [],
      animationIds: ['fade'],
      fontRoles: [{ role: 'display', font: 'Anton (títulos fuertes)' }],
    }
    const system = buildPlannerMessages('algo lindo', context)[0]!.content
    expect(system).not.toContain('RECETA POR CATEGORÍA')
  })
})
