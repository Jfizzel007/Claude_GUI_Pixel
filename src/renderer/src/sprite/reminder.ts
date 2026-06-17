// 7.26b: Lokale (kostenlose) Relevanz-Suche für den Idle-Erinnerungs-Hinweis der Figur. REIN/getestet:
// aus dem jüngsten „Ärger"-Text (Fehlermeldung) Stichworte ziehen und damit den Gehirn-Index matchen.
// Konservativ: kein guter Treffer → null (die Figur erfindet NICHTS — PLAN-Probe). Kein React/IO.
import type { BrainEntry } from '../../../shared/agent'

// Häufige, wenig aussagekräftige Wörter (DE/EN) — fliegen raus, damit nicht jeder Allerweltsbegriff matcht.
const STOPWORDS = new Set([
  'oder', 'und', 'der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen', 'mit', 'aus', 'für', 'auf', 'ist',
  'nicht', 'aber', 'auch', 'noch', 'beim', 'vom', 'zur', 'zum', 'wird', 'wenn', 'dann', 'sich', 'dass',
  'error', 'failed', 'fehler', 'warning', 'this', 'that', 'with', 'from', 'have', 'cannot', 'kein', 'keine'
])

/** Aussagekräftige Stichworte aus Text: Tokens ≥4 Zeichen (Bindestriche erlaubt → `node-pty`), entstoppt, dedup. */
export function keywordsFrom(text: string): string[] {
  const toks = text.toLowerCase().match(/[a-zäöüß0-9][a-zäöüß0-9_-]{3,}/g) ?? []
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of toks) {
    if (STOPWORDS.has(t) || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

/**
 * Wählt den relevantesten Index-Eintrag zu den Stichworten — oder null, wenn nichts gut genug passt.
 * Score: je Treffer in slug+hook +1, lange/spezifische Stichworte (≥6 Zeichen) zählen doppelt.
 * Schwelle = 2 → ein spezifischer Begriff (z. B. `worktree`, `node-pty`) ODER zwei kürzere reichen;
 * ein einzelnes kurzes Allerweltswort reicht NICHT (kein erfundener Hinweis). Pure/testbar.
 */
export function pickReminder(entries: readonly BrainEntry[], keywords: readonly string[]): BrainEntry | null {
  if (keywords.length === 0) return null
  let best: BrainEntry | null = null
  let bestScore = 0
  for (const e of entries) {
    const hay = `${e.slug} ${e.hook}`.toLowerCase()
    let score = 0
    for (const k of keywords) if (hay.includes(k)) score += k.length >= 6 ? 2 : 1
    if (score > bestScore) {
      bestScore = score
      best = e
    }
  }
  return bestScore >= 2 ? best : null
}

/** Kurzer, lesbarer Hinweis-Text aus einem Eintrag: Slug ohne Ordner-Präfix, entkebabt. */
export function reminderLabel(entry: BrainEntry): string {
  const name = entry.slug.replace(/^[^/]+\//, '').replace(/-/g, ' ').trim()
  return `💡 Erinnerung: ${name}`
}
