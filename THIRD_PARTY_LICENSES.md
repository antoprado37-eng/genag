# THIRD_PARTY_LICENSES.md

Registrar acá **toda** dependencia, modelo, fuente y banco de imágenes antes de integrarlo.

## Dependencias actuales

| Paquete | Uso | Licencia | Estado |
|---|---|---|---|
| react / react-dom | interfaz | MIT | ✅ |
| vite | build y servidor de desarrollo | MIT | ✅ |
| @vitejs/plugin-react | integración de React | MIT | ✅ |
| typescript | tipado | Apache-2.0 | ✅ |
| tailwindcss + @tailwindcss/vite | estilos | MIT | ✅ |
| lucide-react | iconos | ISC | ✅ |

## Previstas (a verificar al integrarlas)

| Pieza | Candidato | Licencia | Nota |
|---|---|---|---|
| Motor de dibujo | Fabric.js | MIT | ✅ permitido |
| Validación | Zod | MIT | ✅ |
| Estado de UI | Zustand | MIT | ✅ |
| Quitar fondo | BiRefNet + Transformers.js | MIT | ⚠️ solo BiRefNet; **no** RMBG-2.0 (no comercial) |
| Quitar fondo (alt.) | @imgly/background-removal | AGPL | ❌ evitar |
| PDF | jsPDF + svg2pdf.js | MIT | ✅ |
| Sanitizar SVG | DOMPurify | Apache-2.0 / MPL-2.0 | ✅ |
| ZIP | fflate | MIT | ✅ |
| QR | qr-code-styling | MIT | ✅ |
| Fotos | Pexels / Unsplash | API gratuita | ⚠️ crédito visible, usar URL originales |
| Iconos | Lucide / Tabler / Phosphor | ISC / MIT | ✅ |
| Tipografías | Google Fonts vía Fontsource | OFL / Apache | ✅ uso comercial |
| Subtítulos | Whisper (Transformers.js) | MIT | ✅ |
| Colaboración | Yjs | MIT | después |

## Reglas

1. Sin licencia clara = no se integra.
2. AGPL obliga a publicar el código del servidor. Solo con decisión explícita.
3. Música: nada comercial conocido. Solo audio del usuario o biblioteca verificada tema por
   tema.
