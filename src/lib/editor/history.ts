import type { Command } from './commands'

export type HistoryEntry = { do: Command; undo: Command }

const DEFAULT_LIMIT = 100

/**
 * Historial lineal. Al aplicar un comando nuevo después de deshacer, la rama
 * futura se descarta (comportamiento esperado en editores).
 */
export class History {
  private entries: HistoryEntry[] = []
  private cursor = 0

  constructor(private readonly limit = DEFAULT_LIMIT) {}

  get canUndo(): boolean {
    return this.cursor > 0
  }

  get canRedo(): boolean {
    return this.cursor < this.entries.length
  }

  get depth(): number {
    return this.entries.length
  }

  push(entry: HistoryEntry): void {
    this.entries.length = this.cursor
    this.entries.push(entry)
    if (this.entries.length > this.limit) this.entries.shift()
    this.cursor = this.entries.length
  }

  undo(): Command | null {
    if (!this.canUndo) return null
    this.cursor -= 1
    return this.entries[this.cursor]?.undo ?? null
  }

  redo(): Command | null {
    if (!this.canRedo) return null
    const command = this.entries[this.cursor]?.do ?? null
    this.cursor += 1
    return command
  }

  clear(): void {
    this.entries = []
    this.cursor = 0
  }
}
