import type { PackItem } from '../packs'

type Ornament = { category: string; color: string; accent: string; shape: number }

const SETS: Ornament[] = [
  { category: 'Destellos y estrellas', color: '#D6A84F', accent: '#FFF0BE', shape: 0 },
  { category: 'Flores decorativas', color: '#D77E9B', accent: '#F8D8E4', shape: 1 },
  { category: 'Marcos ornamentales', color: '#B68A52', accent: '#E8D4AC', shape: 2 },
  { category: 'Cintas y etiquetas', color: '#A85F72', accent: '#F4D5DC', shape: 3 },
  { category: 'Formas orgánicas', color: '#8D83C8', accent: '#D9D3F4', shape: 4 },
  { category: 'Flechas y trazos', color: '#397E83', accent: '#B9E1DC', shape: 5 },
  { category: 'Sellos y emblemas', color: '#B9823E', accent: '#F5E4BD', shape: 6 },
  { category: 'Corazones y símbolos', color: '#D66E89', accent: '#F8C8D5', shape: 7 },
]

function artwork(set: Ornament, n: number): string {
  const { color, accent, shape } = set
  const rotate = n * 13 - 55
  let body = ''
  if (shape === 0) {
    body = n % 2
      ? '<path d="M500 80 L550 420 900 500 550 580 500 920 450 580 100 500 450 420Z"/><circle cx="500" cy="500" r="110" fill="none" stroke-width="24"/>'
      : '<path d="M500 70 C555 390 610 445 930 500 C610 555 555 610 500 930 C445 610 390 555 70 500 C390 445 445 390 500 70Z"/>'
  } else if (shape === 1) {
    body = Array.from({length: 8}, (_,i)=>`<ellipse cx="500" cy="290" rx="${95+n*3}" ry="${220-n*4}" transform="rotate(${i*45} 500 500)" fill="${i%2?accent:color}"/>`).join('') + '<circle cx="500" cy="500" r="82" fill="#F4C85D"/>'
  } else if (shape === 2) {
    const inset = 90 + n * 9
    body = `<rect x="${inset}" y="${inset}" width="${1000-inset*2}" height="${1000-inset*2}" rx="${n%2?24:150}" fill="none" stroke-width="${18+n%4*5}"/><rect x="${inset+42}" y="${inset+42}" width="${916-inset*2}" height="${916-inset*2}" rx="${n%2?12:120}" fill="none" stroke="${accent}" stroke-width="9" stroke-dasharray="${n%2?'2 24':'none'}"/>`
  } else if (shape === 3) {
    body = `<path d="M100 260 Q500 ${130+n*12} 900 260 L830 500 900 740 Q500 ${870-n*12} 100 740 L170 500Z" /><path d="M100 260 L250 500 100 740 M900 260 L750 500 900 740" fill="none" stroke="${accent}" stroke-width="24"/>`
  } else if (shape === 4) {
    body = `<path d="M160 480 C70 210 330 80 500 210 C700 10 970 190 850 430 C1050 650 790 900 570 790 C350 980 100 780 210 600Z" /><path d="M240 510 C350 360 650 650 780 390" fill="none" stroke="${accent}" stroke-width="28" stroke-linecap="round"/>`
  } else if (shape === 5) {
    body = `<path d="M120 500 H820 M650 300 L850 500 650 700" fill="none" stroke-width="${34+n%4*8}" stroke-linecap="round" stroke-linejoin="round"/><path d="M180 350 Q430 ${220+n*10} 650 350" fill="none" stroke="${accent}" stroke-width="18" stroke-linecap="round"/>`
  } else if (shape === 6) {
    body = `<path d="M500 80 L620 170 770 150 830 290 950 390 900 540 930 690 780 770 700 910 540 880 390 930 300 790 160 720 190 560 80 430 190 300 250 160 410 190Z" fill="${accent}" stroke="${color}" stroke-width="24"/><circle cx="500" cy="500" r="260" fill="none" stroke="${color}" stroke-width="18" stroke-dasharray="12 20"/>`
  } else {
    body = n%2
      ? '<path d="M500 850 C390 740 130 570 130 350 C130 120 420 100 500 300 C580 100 870 120 870 350 C870 570 610 740 500 850Z"/>'
      : '<path d="M500 130 L590 390 870 390 645 555 730 830 500 665 270 830 355 555 130 390 410 390Z"/>'
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><g transform="rotate(${rotate} 500 500)" fill="${color}" stroke="${color}" stroke-linejoin="round" stroke-linecap="round">${body}</g><circle cx="${120+n*71%760}" cy="${130+n*43%740}" r="${12+n%5*4}" fill="${accent}"/><circle cx="${820-n*37%700}" cy="${840-n*59%700}" r="${10+n%4*5}" fill="${accent}"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const PREMIUM_ORNAMENT_ITEMS: PackItem[] = SETS.flatMap((set) =>
  Array.from({ length: 10 }, (_, index) => {
    const name = `${set.category} ${String(index + 1).padStart(2, '0')}`
    return {
      url: artwork(set, index),
      name,
      folder: 'Elementos',
      pack: 'complementos-premium-80',
      search: `elementos complementos decoracion ${set.category} ${name} sticker ornamento genag`,
      width: 1000,
      height: 1000,
      alpha: true,
    }
  }),
)
