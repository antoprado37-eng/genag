import type { AiMessage } from './provider'
import type { PlannerContextData } from './context'

/**
 * GENA AI — prompt del planner.
 *
 * El modelo devuelve SOLO un JSON con la forma
 * `{ "proposals": [ DesignSpec, DesignSpec, DesignSpec ] }`.
 * Cada spec se valida con el Zod de `layout.ts` y se compila con
 * `compileDesign`: lo que no cumple el contrato se descarta.
 */

const SPEC_CONTRACT = `
Contrato de cada propuesta (DesignSpec):
{
  "name": string (1..120),
  "presetId": string de la lista de presets, o "width"/"height" enteros 16..20000,
  "background": { "color": "#hex" } | { "gradient": { "from": "#hex", "to": "#hex", "angle": 0..360 } } | { "asset": "<url de la lista>" },
  "palette": { "nombreToken": "#hex" } (opcional),
  "pages": [ { "elements": [ ElementSpec... ] } ]  (1..20 páginas, hasta 120 elementos por página)
}
ElementSpec (rectángulos en fracciones 0..1 de la página; x/y pueden salir apenas del rango para sangrados):
- { "kind": "text", "text": "...", "role": "title"|"subtitle"|"body"|"caption",
    "rect": {"x","y","w","h"}, "color": "#hex" o "$token", "font": "display"|"sans"|"serif"|"mono",
    "align": "left"|"center"|"right", "weight": 400|700, "italic": bool }
- { "kind": "image", "asset": "<url de la lista>", "rect": {...},
    "frame": "rect"|"circle"|"star"|"heart"|"triangle", "fit": "cover"|"contain", "radius": number }
- { "kind": "shape", "shape": "rect"|"ellipse"|"star"|"triangle"|"heart"|"diamond",
    "rect": {...}, "fill": "#hex", "stroke": "#hex", "strokeWidth": number, "radius": number }
- { "kind": "svg", "asset": "<url de la lista>", "rect": {...}, "color": "#hex" }
- { "kind": "table", "rect": {...}, "rows": 1..12, "cols": 1..8, "cells": ["...", ...], "headerFill": "#hex", "cellFill": "#hex" }
- { "kind": "chart", "rect": {...}, "labels": ["..."], "values": [números], "barColor": "#hex" }
Todos aceptan opcionalmente: "opacity" 0..1 y "animation": { "preset": <id de la lista>, "delay": s, "duration": s, "intensity": n, "repeat": 1..5, "direction": "left"|"right"|"up"|"down" }.
`

export function buildPlannerMessages(
  prompt: string,
  context: PlannerContextData,
  retryError?: string,
  maxProposals = 3,
): AiMessage[] {
  const system = [
    'Sos el diseñador de GENAG Studio. Generás propuestas de diseño completas y listas para editar.',
    `Respondé ÚNICAMENTE con un JSON válido con la forma { "proposals": [...] } y hasta ${maxProposals} propuestas DIFERENTES del mismo pedido (variá layout, paleta, tipografía o fondo entre propuestas).`,
    SPEC_CONTRACT,
    `Preset: ${context.presetId} (${context.presetLabel}, ${context.presetWidth}×${context.presetHeight}). Usalo salvo que el pedido pida otro tamaño.`,
    `Tipografías por rol: ${context.fontRoles.map((entry) => `${entry.role} = ${entry.font}`).join('; ')}.`,
    `Animaciones permitidas (ids exactos): ${context.animationIds.join(', ')}.`,
    'Assets autorizados (copiá la url EXACTA; no inventes ninguna otra):',
    JSON.stringify(context.assets),
    'Reglas: jerarquía visual clara (un título manda); márgenes internos de al menos 0.06; textos cortos y legibles; contraste suficiente entre texto y fondo; no repitas el mismo asset en todas las propuestas si la lista ofrece alternativas.',
  ].join('\n')

  const userParts = [`Pedido del usuario: ${prompt.trim()}`]
  if (retryError) {
    userParts.push(
      `Atención: la propuesta anterior no compiló (${retryError}). Generá las propuestas corrigiendo ese problema, sin cambiar la intención del pedido.`,
    )
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n') },
  ]
}
