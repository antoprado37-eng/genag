import JSZip from 'jszip'
import { safeParseDocument, type DesignDocument } from '../document/schema'

export type TemplateImport = {
  fileName: string
  doc: DesignDocument
}

/**
 * Lee un ZIP de plantillas: busca archivos `.json` adentro y se queda con los
 * que son diseños válidos de Estudio. Los demás archivos se ignoran.
 */
export async function parseTemplateZip(source: Blob | Uint8Array): Promise<TemplateImport[]> {
  const zip = await JSZip.loadAsync(source)
  const entries = Object.values(zip.files)
    .filter((entry) => !entry.dir && /\.json$/i.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name))

  const imports: TemplateImport[] = []
  for (const entry of entries) {
    try {
      const parsed = safeParseDocument(JSON.parse(await entry.async('string')))
      if (parsed.ok) imports.push({ fileName: entry.name, doc: parsed.document })
    } catch {
      // No es una plantilla válida: se saltea y se sigue con el resto.
    }
  }
  return imports
}
