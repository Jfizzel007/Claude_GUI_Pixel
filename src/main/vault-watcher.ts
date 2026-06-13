// Vault-Dateiwatcher (Schritt 4.2): kapselt chokidar, kein Electron-Import.
// Meldet .md-Änderungen als POSIX-Relativpfade ab Vault-Wurzel.
import * as path from 'path'
import chokidar from 'chokidar'
import type { VaultChange } from '../shared/agent'

/**
 * Startet einen Dateiwatcher auf `root`. Ruft `onChange` bei .md-Änderungen auf.
 * Versteckte Ordner (.git, .obsidian usw.) werden ignoriert.
 * Gibt ein Objekt mit `close()` zurück.
 */
export function createVaultWatcher(
  root: string,
  onChange: (change: VaultChange) => void
): { close: () => Promise<void> } {
  const watcher = chokidar.watch(root, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 },
    ignored: (p: string) => p.split(/[\\/]/).some((seg) => seg.startsWith('.'))
  })

  function emit(type: VaultChange['type'], absPath: string): void {
    if (!absPath.endsWith('.md')) return
    const rel = path.relative(root, absPath).split(path.sep).join('/')
    onChange({ type, path: rel })
  }

  watcher.on('add', (p) => emit('add', p))
  watcher.on('change', (p) => emit('change', p))
  watcher.on('unlink', (p) => emit('unlink', p))
  watcher.on('error', () => {
    // Fehler abfangen — kein Crash, kein Log-Flood.
  })

  return {
    close: () => watcher.close()
  }
}
