import type { PackItem } from '../packs'

type PremiumTheme = { name: string; colors: [string, string, string]; motif: number }

const THEMES: PremiumTheme[] = [
  { name: 'Mármol imperial', colors: ['#f8f2e9', '#c8b18c', '#80674c'], motif: 0 },
  { name: 'Obsidiana dorada', colors: ['#090b12', '#252633', '#e7b95e'], motif: 1 },
  { name: 'Jardín botánico', colors: ['#102c25', '#47745a', '#d5c99a'], motif: 2 },
  { name: 'Seda satinada', colors: ['#321a46', '#bd76ad', '#f4d8e9'], motif: 3 },
  { name: 'Neón cyber', colors: ['#080d25', '#172e60', '#36e7ff'], motif: 4 },
  { name: 'Cielo etéreo', colors: ['#f4b9ce', '#8c8be2', '#fff0d7'], motif: 5 },
  { name: 'Piedra oceánica', colors: ['#092f3c', '#167b83', '#d3b58a'], motif: 6 },
  { name: 'Flores de cerezo', colors: ['#f9dce7', '#d88eaa', '#fff8f0'], motif: 7 },
  { name: 'Geometría editorial', colors: ['#f4eee3', '#d4c7b4', '#b55b43'], motif: 8 },
  { name: 'Galaxia prisma', colors: ['#100d2e', '#4c267c', '#52d9e8'], motif: 9 },
]

function makeArtwork(theme: PremiumTheme, variation: number): string {
  const [a, b, c] = theme.colors
  const id = `premium-${theme.motif}-${variation}`
  let shapes = ''
  if (theme.motif === 0 || theme.motif === 1 || theme.motif === 6) {
    for (let i = 0; i < 9; i++) {
      const y = 90 + i * 185 + variation * 13
      shapes += `<path d="M-100 ${y} C180 ${y-145} 340 ${y+180} 620 ${y-12} S1010 ${y-130} 1320 ${y+55}" fill="none" stroke="${i%2 ? '#ffffff' : c}" stroke-width="${i%2 ? 4 : 13}" opacity=".3"/>`
    }
  } else if (theme.motif === 2 || theme.motif === 7) {
    for (let i = 0; i < 22; i++) {
      const x = (i * 173 + variation * 79) % 1300
      const y = (i * 239 + variation * 113) % 1700
      shapes += `<g transform="translate(${x} ${y}) rotate(${i*31})" opacity=".58"><ellipse rx="21" ry="88" fill="${c}"/><ellipse rx="21" ry="88" fill="${a}" transform="rotate(60)"/><ellipse rx="21" ry="88" fill="${b}" transform="rotate(120)"/><circle r="17" fill="${c}"/></g>`
    }
  } else if (theme.motif === 3 || theme.motif === 5) {
    for (let i = 0; i < 8; i++) {
      const y = 100 + i * 210
      shapes += `<path d="M-120 ${y} C180 ${y-230+variation*22} 440 ${y+230} 760 ${y-25} S1110 ${y-175} 1320 ${y+45}" fill="none" stroke="${i%2 ? c : '#ffffff'}" stroke-width="${58-i*5}" opacity=".2"/>`
    }
  } else if (theme.motif === 4 || theme.motif === 9) {
    for (let i = 0; i < 16; i++) {
      const x = (i * 137 + variation * 47) % 1450 - 120
      shapes += `<path d="M${x} -100 L${x-230} 1700" stroke="${i%2 ? c : '#ffffff'}" stroke-width="${i%3+2}" opacity=".25"/>`
    }
    for (let i = 0; i < 10; i++) {
      const x = (i*179+variation*61)%1200, y = (i*263+variation*89)%1600
      shapes += `<circle cx="${x}" cy="${y}" r="${65+i%4*30}" fill="none" stroke="${c}" stroke-width="3" opacity=".35"/>`
    }
  } else {
    for (let i = 0; i < 15; i++) {
      const x = (i*149+variation*53)%1300, y = (i*211+variation*71)%1700
      shapes += `<circle cx="${x}" cy="${y}" r="${48+i%5*24}" fill="none" stroke="${c}" stroke-width="${i%3+2}" opacity=".26"/>`
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600"><defs><linearGradient id="${id}" x1="${variation%2 ? '0' : '.1'}" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset=".56" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><radialGradient id="light"><stop stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><pattern id="grain" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="5" cy="8" r="1" fill="${c}" opacity=".22"/><circle cx="31" cy="27" r=".8" fill="${c}" opacity=".18"/></pattern><filter id="soft"><feGaussianBlur stdDeviation="38"/></filter></defs><rect width="1200" height="1600" fill="url(#${id})"/><circle cx="${170+variation*97}" cy="${230+variation*61}" r="330" fill="url(#light)" filter="url(#soft)" opacity=".5"/>${shapes}<rect width="1200" height="1600" fill="url(#grain)" opacity=".35"/><rect x="32" y="32" width="1136" height="1536" rx="32" fill="none" stroke="${c}" stroke-opacity=".18" stroke-width="2"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const PREMIUM_BACKGROUND_ITEMS: PackItem[] = THEMES.flatMap((theme, themeIndex) =>
  Array.from({ length: 5 }, (_, index) => {
    const name = `${theme.name} ${String(index + 1).padStart(2, '0')}`
    return {
      url: makeArtwork(theme, index),
      name,
      folder: 'Fondos',
      pack: 'coleccion-premium-50',
      search: `fondos premium ${theme.name} ${name} elegante profesional ${theme.motif}`,
      width: 1200,
      height: 1600,
      alpha: false,
    }
  }),
)
