import { lazy, Suspense, useState } from 'react'
import Home from './components/Home'
import type { DesignDocument } from './lib/document/schema'
import type { Preset } from './lib/formats'

// El editor carga Fabric.js (~450 KB) solo cuando hace falta. La portada
// queda liviana, importante en celulares y equipos con poca memoria.
const Editor = lazy(() => import('./components/editor/Editor'))

type Session = {
  preset: Preset
  doc?: DesignDocument
}

function presetForDocument(doc: DesignDocument): Preset {
  const page = doc.pages[0]
  return {
    id: `proyecto-${doc.id}`,
    label: doc.name,
    hint: '',
    width: page?.width ?? 1080,
    height: page?.height ?? 1080,
    group: 'Otros',
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)

  if (session) {
    return (
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Cargando editor…
          </div>
        }
      >
        <Editor
          key={session.doc?.id ?? session.preset.id}
          preset={session.preset}
          initialDoc={session.doc}
          onExit={() => setSession(null)}
        />
      </Suspense>
    )
  }

  return (
    <Home
      onPick={(preset) => setSession({ preset })}
      onOpenProject={(doc) => setSession({ preset: presetForDocument(doc), doc })}
    />
  )
}
