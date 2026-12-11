# THIRD_PARTY_LICENSES.md

Registrar acá **toda** dependencia, modelo, fuente, banco de imágenes o música **antes** de
integrarla. Sin licencia clara, no se integra.

## En uso

| Componente | Uso | Licencia |
|---|---|---|
| react / react-dom | Interfaz | MIT |
| vite / @vitejs/plugin-react | Build y servidor de desarrollo | MIT |
| typescript | Tipado | Apache-2.0 |
| tailwindcss / @tailwindcss/vite | Estilos | MIT |
| lucide-react | Iconos | ISC |
| fabric | Motor de dibujo del lienzo | MIT |
| zod | Validación de documentos y comandos | MIT |
| zustand | Estado de la interfaz | MIT |
| vitest | Pruebas | MIT |

## Previstos (verificar la licencia al integrarlos)

| Componente | Uso | Licencia | Etapa |
|---|---|---|---|
| Google Fonts vía Fontsource | Tipografías | OFL / Apache-2.0 | 1 / 3 |
| jsPDF + svg2pdf.js | Exportar PDF | MIT | 2 |
| fflate | Exportar ZIP | MIT | 2 |
| DOMPurify | Sanitizar SVG | Apache-2.0 / MPL-2.0 | 2 |
| BiRefNet (ONNX) + Transformers.js | Quitar fondo en el dispositivo | MIT / Apache-2.0 | 3 |
| qr-code-styling | Códigos QR | MIT | 3 |
| Whisper vía Transformers.js | Subtítulos automáticos | MIT | 6 |
| Yjs | Colaboración en tiempo real | MIT | Futuro |

## Prohibidos

| Componente | Motivo |
|---|---|
| @imgly/background-removal | AGPL: obligaría a publicar el código de la plataforma. |
| RMBG-1.4 / RMBG-2.0 | Licencia no comercial. |
| Recursos, plantillas o marca de Canva o CapCut | Protegidos por marca y derechos de autor. |
| Canciones comerciales sin licencia de sincronización | Derechos de autor. |

## Servicios externos con condiciones

| Servicio | Condiciones clave |
|---|---|
| Pexels API | Crédito visible a Pexels y al fotógrafo; 200 pedidos/hora y 20.000/mes por defecto. |
| Unsplash API | Usar las URL que devuelve la API, crédito al autor, no replicar su experiencia; claves solo en el servidor. |
| Jamendo | API gratuita solo para apps no comerciales; uso comercial requiere licencia aparte. |

## Reglas

1. Sin licencia clara = no se integra.
2. AGPL obliga a publicar el código del servidor: solo con decisión explícita del dueño.
3. Revisar la licencia y anotarla **antes** de agregar la dependencia al `package.json`.
4. `npm audit` antes de cada versión; no silenciar avisos críticos.
5. Música: nada comercial conocido. Solo audio del usuario o biblioteca verificada tema por tema.
