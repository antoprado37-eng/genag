import { lazy, Suspense, useState } from 'react'
import Home from './components/Home'
import type { Preset } from './lib/formats'

// El editor carga Fabric.js (~450 KB) solo cuando hace falta. La portada
// queda liviana, importante en celulares y equipos con poca memoria.
const Editor = lazy(() => import('./components/editor/Editor'))

export default function App() {
  const [preset, setPreset] = useState<Preset | null>(null)

  if (preset) {
    return (
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Cargando editor…
          </div>
        }
      >
        <Editor preset={preset} onExit={() => setPreset(null)} />
      </Suspense>
    )
  }

  return <Home onPick={setPreset} />
}
