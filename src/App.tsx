import { useState } from 'react'
import Home from './components/Home'
import EditorShell from './components/EditorShell'
import type { Preset } from './lib/formats'

export default function App() {
  const [preset, setPreset] = useState<Preset | null>(null)

  if (preset) {
    return <EditorShell preset={preset} onExit={() => setPreset(null)} />
  }

  return <Home onPick={setPreset} />
}
