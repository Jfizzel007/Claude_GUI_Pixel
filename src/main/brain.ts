// 7.7 (Index-First erzwingen): Stellt den Gehirn-Kontext einer Dashboard-Anfrage zusammen —
// Selbst-Kern (app-brain/core.md, immer) + Projekt-Index (vault/index.md, gekürzt) als „Karte
// zuerst" (Memory-Store-Muster: erst der Index, dann gezielt 1–3 Seiten öffnen, nie alles laden).
// PURE Funktion (keine IO, kein Electron) -> ohne SDK/FS testbar; die Datei-Zugriffe leben in ipc.ts.

/** Kappung gegen einen wuchernden Index (Bloat-Schutz); der kuratierte Index liegt heute klar darunter. */
export const INDEX_MAX_CHARS = 12000

/**
 * Fügt den Projekt-Index als klar abgegrenzten Block an den Selbst-Kern.
 * - Beide leer -> '' ; nur einer vorhanden -> nur dieser (kein leerer Block, kein loser Trenner).
 * - `vaultRoot` (optional) = absolute Wurzel der gefundenen index.md, damit der Agent eine Seite gezielt
 *   per Read öffnen kann (der Index selbst nutzt nur `[[slug]]`-Verweise ohne Pfad).
 */
export function composeBrainContext(core: string, vaultIndex: string, vaultRoot = ''): string {
  const parts: string[] = []

  const trimmedCore = core.trim()
  if (trimmedCore) parts.push(trimmedCore)

  const trimmedIndex = vaultIndex.trim()
  if (trimmedIndex) {
    const capped =
      trimmedIndex.length > INDEX_MAX_CHARS
        ? `${trimmedIndex.slice(0, INDEX_MAX_CHARS)}\n\n…(Index gekürzt — vollständig in vault/index.md)`
        : trimmedIndex
    const rootHint = vaultRoot
      ? ` Vault-Wurzel: \`${vaultRoot}\` — eine Seite gezielt per Read öffnen, z. B. \`${vaultRoot}/lessons/<slug>.md\`.`
      : ''
    parts.push(
      `## Projekt-Gehirn — Index zuerst\n` +
        `KARTE des Projekt-Gehirns (vault/). Bei Wissensfragen ZUERST hier schauen, dann nur die ` +
        `1–3 relevanten Seiten öffnen (Read) — nie alles laden.${rootHint}\n\n${capped}`
    )
  }

  return parts.join('\n\n---\n\n')
}
