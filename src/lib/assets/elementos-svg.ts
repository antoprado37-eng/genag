/**
 * Adornos SVG de la casa: siluetas en un solo color de relleno, listas para
 * recolorear desde Propiedades (Color del adorno) y escalar sin perder calidad.
 */
export type SvgElemento = {
  name: string
  svg: string
  url: string
}

function elemento(name: string, body: string): SvgElemento {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${body}</svg>`
  return { name, svg, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` }
}

const F = '#111827'

export const SVG_ELEMENTOS: SvgElemento[] = [
  elemento(
    'Corona',
    `<path d="M12 72 L22 34 L39 56 L50 28 L61 56 L78 34 L88 72 Z" fill="${F}"/><rect x="12" y="76" width="76" height="8" rx="4" fill="${F}"/>`,
  ),
  elemento('Estrella', `<polygon points="50,8 62,38 94,38 68,58 78,90 50,70 22,90 32,58 6,38 38,38" fill="${F}"/>`),
  elemento(
    'Corazón',
    `<path d="M50 88 C20 62 8 44 8 28 C8 14 20 6 32 6 C42 6 48 12 50 20 C52 12 58 6 68 6 C80 6 92 14 92 28 C92 44 80 62 50 88 Z" fill="${F}"/>`,
  ),
  elemento('Rayo', `<polygon points="55,5 20,55 42,55 35,95 80,42 56,42" fill="${F}"/>`),
  elemento(
    'Escudo',
    `<path d="M50 5 L88 18 V48 C88 72 72 88 50 96 C28 88 12 72 12 48 V18 Z" fill="${F}"/>`,
  ),
  elemento(
    'Espada',
    `<polygon points="50,4 58,20 54,62 46,62 42,20" fill="${F}"/><rect x="28" y="62" width="44" height="8" rx="4" fill="${F}"/><rect x="46" y="70" width="8" height="18" fill="${F}"/><circle cx="50" cy="93" r="6" fill="${F}"/>`,
  ),
  elemento(
    'Trofeo',
    `<path d="M25 15 H75 V35 C75 55 65 68 50 68 C35 68 25 55 25 35 Z" fill="${F}"/><path d="M25 22 C10 22 8 42 24 46" fill="none" stroke="${F}" stroke-width="7"/><path d="M75 22 C90 22 92 42 76 46" fill="none" stroke="${F}" stroke-width="7"/><rect x="45" y="68" width="10" height="14" fill="${F}"/><rect x="32" y="82" width="36" height="8" rx="3" fill="${F}"/>`,
  ),
  elemento('Gema', `<polygon points="30,15 70,15 88,40 50,90 12,40" fill="${F}"/>`),
  elemento(
    'Cohete',
    `<path d="M50 5 C65 20 70 40 65 65 L35 65 C30 40 35 20 50 5 Z" fill="${F}"/><polygon points="35,58 20,82 38,78" fill="${F}"/><polygon points="65,58 80,82 62,78" fill="${F}"/><circle cx="50" cy="38" r="10" fill="#000000" fill-opacity="0.25"/><path d="M42 70 C45 80 50 92 50 98 C50 92 55 80 58 70 Z" fill="${F}"/>`,
  ),
  elemento(
    'Mando',
    `<rect x="10" y="35" width="80" height="45" rx="20" fill="${F}"/><rect x="22" y="52" width="18" height="6" rx="3" fill="#000000" fill-opacity="0.35"/><rect x="28" y="46" width="6" height="18" rx="3" fill="#000000" fill-opacity="0.35"/><circle cx="68" cy="50" r="5" fill="#000000" fill-opacity="0.35"/><circle cx="78" cy="60" r="5" fill="#000000" fill-opacity="0.35"/>`,
  ),
  elemento(
    'Auriculares',
    `<path d="M20 75 V45 C20 22 35 12 50 12 C65 12 80 22 80 45 V75" fill="none" stroke="${F}" stroke-width="9"/><rect x="13" y="62" width="15" height="25" rx="6" fill="${F}"/><rect x="72" y="62" width="15" height="25" rx="6" fill="${F}"/>`,
  ),
  elemento(
    'Fuego',
    `<path d="M50 5 C60 20 78 32 78 55 C78 75 65 90 50 90 C35 90 22 75 22 58 C22 45 30 38 36 30 C36 42 40 48 44 50 C42 35 44 18 50 5 Z" fill="${F}"/>`,
  ),
  elemento(
    'Luna',
    `<path d="M66 8 C45 15 32 32 32 52 C32 72 45 88 66 95 C48 97 20 79 20 50 C20 21 48 5 66 8 Z" fill="${F}"/>`,
  ),
  elemento(
    'Sol',
    `<circle cx="50" cy="50" r="18" fill="${F}"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(45 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(90 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(135 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(180 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(225 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(270 50 50)"/><rect x="46" y="6" width="8" height="20" rx="4" fill="${F}" transform="rotate(315 50 50)"/>`,
  ),
  elemento(
    'Alas',
    `<path d="M48 30 C30 15 12 12 4 22 C14 28 16 38 12 48 C22 48 28 54 28 62 C36 56 44 44 48 30 Z" fill="${F}"/><path d="M52 30 C70 15 88 12 96 22 C86 28 84 38 88 48 C78 48 72 54 72 62 C64 56 56 44 52 30 Z" fill="${F}"/>`,
  ),
  elemento(
    'Chat',
    `<rect x="12" y="18" width="76" height="52" rx="12" fill="${F}"/><polygon points="30,68 30,88 52,68" fill="${F}"/><circle cx="35" cy="44" r="5" fill="#000000" fill-opacity="0.3"/><circle cx="50" cy="44" r="5" fill="#000000" fill-opacity="0.3"/><circle cx="65" cy="44" r="5" fill="#000000" fill-opacity="0.3"/>`,
  ),
]
