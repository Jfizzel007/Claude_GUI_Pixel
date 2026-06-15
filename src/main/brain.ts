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

// ── 7.8: Auto-Write-back ins Gehirn ──────────────────────────────────────────
// Self-Steering- und Trainings-Läufe hinterlassen automatisch einen kuratierbaren Stub im Projekt-Gehirn
// (vault/daily/). PURE (Inhalt + Dateiname) — die IO (Wurzel finden, schreiben) lebt in ipc.ts. Haltung:
// „Stub, nicht Wahrheit" — klar als auto-generiert markiert; das Einordnen/Verdichten macht `/dream`.

export type WritebackKind = 'selfsteer' | 'training'

export interface WritebackStub {
  kind: WritebackKind
  /** Kurzer Titel (Task bzw. Trainings-Spezialist) — fließt in Überschrift + Dateinamen-Slug. */
  title: string
  /** ISO-Zeitstempel (z. B. new Date().toISOString()); nur das Datum landet in Text + Dateiname. */
  when: string
  /** Self-Steering: Ausgang des Laufs. */
  outcome?: 'applied' | 'gatefail' | 'discarded'
  /** Self-Steering: Reviewer-Urteil (advisory). */
  verdict?: 'pass' | 'fail' | 'unknown'
  /** Training: Judge-Score 0–100. */
  score?: number
  /** Optionaler Befund/Notiz (Judge-Finding o. Ä.). */
  note?: string
  /** area:-Frontmatter; Default richtet sich nach `kind`. */
  area?: string
}

/** Titel → dateinamenfreundlicher Slug (a–z0–9 + Bindestriche; Umlaute übersetzt). Leer → „eintrag". */
export function slugify(title: string, max = 48): string {
  const s = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s.slice(0, max).replace(/-+$/g, '') || 'eintrag'
}

/** Relativer Vault-Pfad des Stubs: `daily/<YYYY-MM-DD>-<kind>-<slug>-<stamp>.md` (Stamp ⇒ kein Clobber). */
export function writebackStubPath(kind: WritebackKind, title: string, when: string, stamp: string): string {
  return `daily/${when.slice(0, 10)}-${kind}-${slugify(title)}-${stamp}.md`
}

/** Baut den Markdown-Stub (Frontmatter + Auto-Hinweis + Fakten). PURE — leere Felder werden weggelassen. */
export function buildWritebackStub(s: WritebackStub): string {
  const date = s.when.slice(0, 10)
  const area = s.area ?? (s.kind === 'training' ? 'training' : 'general')
  const heading = s.kind === 'selfsteer' ? 'Self-Steering-Lauf' : 'Trainings-Lauf'
  const lines = [
    '---',
    `area: ${area}`,
    `tags: [auto-writeback, ${s.kind}]`,
    '---',
    '',
    `# ${heading}: ${s.title}`,
    '',
    '> ⚙️ Auto-generiert (7.8 Write-back). **Stub, nicht kuratiert** — vom `/dream` einordnen, verdichten',
    '> oder löschen. Belegt, DASS der Lauf stattfand; das WARUM/die Lehre ergänzt die Kuratierung.',
    '',
    `- **Datum:** ${date}`
  ]
  if (s.outcome) lines.push(`- **Ausgang:** ${s.outcome}`)
  if (s.verdict) lines.push(`- **Reviewer:** ${s.verdict}`)
  if (typeof s.score === 'number') lines.push(`- **Score:** ${s.score}`)
  if (s.note && s.note.trim()) lines.push(`- **Befund:** ${s.note.trim()}`)
  lines.push('', 'Verknüpft: [[index]]', '')
  return lines.join('\n')
}
