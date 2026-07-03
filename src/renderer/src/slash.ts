// Command-Sichtbarkeit im Composer (Live-Befund 2026-07-03: getipptes `/dream` im falschen Ordner →
// leerer Turn, GUI sagt „erfolgreich"). Reine Helfer, vom UI getrennt testbar: aus der Eingabe den
// Slash-Token ziehen und gegen die ECHTEN Befehle des aktuellen Ordners (SDK-init `slash_commands`)
// matchen. Die UI zeigt Treffer beim Tippen und warnt bei unbekannten Befehlen VOR dem Senden.

/** Slash-Befehl-Token der Eingabe („/dream args" → „dream"), sonst ''. Nur wenn die Eingabe mit / beginnt. */
export function parseSlashToken(input: string): string {
  const m = input.match(/^\s*\/([A-Za-z0-9:_-]*)/)
  return m ? m[1].toLowerCase() : ''
}

/** Ist die Eingabe der Form nach ein Slash-Befehl (beginnt mit „/")? */
export function isSlashInput(input: string): boolean {
  return /^\s*\//.test(input)
}

export interface SlashHint {
  /** Passende bekannte Befehle (Präfix-Match, alphabetisch, gekappt). */
  matches: string[]
  /** true = Befehle sind bekannt UND der getippte Token matcht KEINEN (→ Warnung anzeigen). */
  unknown: boolean
}

/**
 * Hinweis für den Composer: Präfix-Treffer + Unbekannt-Warnung. `commands` leer (noch keine init-Message
 * gesehen) → nie „unknown" behaupten (wir WISSEN es nicht) und keine Treffer. Vergleich case-insensitiv;
 * Befehle können mit oder ohne führenden „/" geliefert werden.
 */
export function slashHint(input: string, commands: readonly string[], cap = 8): SlashHint {
  if (!isSlashInput(input) || commands.length === 0) return { matches: [], unknown: false }
  const token = parseSlashToken(input)
  const norm = commands
    .map((c) => c.replace(/^\//, '').trim())
    .filter((c) => c !== '')
  const matches = [...new Set(norm.filter((c) => c.toLowerCase().startsWith(token)))].sort().slice(0, cap)
  // „unbekannt" erst behaupten, wenn der Token abgeschlossen wirkt (Leerzeichen folgt) ODER kein
  // bekannter Befehl mehr mit ihm beginnt — beim Tippen von „/dre" ist „dream" noch ein Treffer.
  const unknown = token !== '' && matches.length === 0
  return { matches, unknown }
}
