// Transducer („Reibung festhalten"): wandelt gefühlte Reibung MITTEN in der Arbeit in einen rohen,
// gespeicherten Invarianten-Kandidaten — damit Brüche nicht weggeklickt/vergessen werden (belegter Default,
// vgl. [[lessons/auto-lesson-vorschlag-ui]]). DUMM BY DESIGN: nur Serialisierung von Kontext, KEIN LLM/runQuery
// (Anti-Goodhart — der Optimierer darf nicht seine eigenen Prüfungen schreiben). Diese Reinheit wird per Test
// erzwungen (friction.test.ts: keine SDK-/runQuery-Referenz). Der Mensch kuratiert den Kandidaten später zu
// einer echten Eval-Invariante (scripts/ui-verify.mjs, Bruch-Probe → Exit 1). Pure Builder → testbar.
import { slugify } from './brain'
import type { FrictionCapture } from '../shared/agent'

/** Relativer Vault-Pfad des Kandidaten: `friction/<YYYY-MM-DD>-<slug>-<stamp>.md` (Stamp ⇒ kein Clobber). */
export function frictionStubPath(action: string, when: string, stamp: string): string {
  return `friction/${when.slice(0, 10)}-${slugify(action || 'reibung')}-${stamp}.md`
}

/** Baut den Markdown-Kandidaten (Frontmatter + Felder). PURE — leere Felder werden weggelassen. */
export function buildFrictionStub(c: FrictionCapture, when: string): string {
  const date = when.slice(0, 10)
  const lines: string[] = [
    '---',
    'area: general',
    'tags: [friction, invariant-kandidat]',
    '---',
    '',
    `# Reibung ${date}`,
    '',
    '> Roh festgehaltener Reibungs-/Bruch-Fall (Transducer). KEIN auto-generierter Test — der Mensch kuratiert',
    '> ihn zu einer Eval-Invariante (`scripts/ui-verify.mjs`, Bruch-Probe → Exit 1) und löscht ihn dann.',
    ''
  ]
  const field = (label: string, v?: string): void => {
    if (v && v.trim()) lines.push(`**${label}:** ${v.trim()}`)
  }
  field('Aktion (was wolltest du)', c.action)
  field('Zustand', c.state)
  field('Erwartet', c.expected)
  field('Passiert', c.actual)
  if (c.context && c.context.trim()) {
    lines.push('', `*Kontext:* ${c.context.trim()}`)
  }
  return lines.join('\n') + '\n'
}

/** Mindestens ein inhaltliches Feld muss gefüllt sein, sonst lohnt das Festhalten nicht. */
export function frictionHasContent(c: FrictionCapture): boolean {
  return [c.action, c.state, c.expected, c.actual].some((v) => typeof v === 'string' && v.trim() !== '')
}

/** Whitespace normalisieren + auf `n` Zeichen kürzen (… am Ende). Rein. */
function clip(s: string, n: number): string {
  const t = (s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/**
 * Auto-Capture (error-only): aus einem fehlgeschlagenen Chat-/Cross-Check-Lauf einen rohen Friction-Kandidaten
 * ableiten — PUSH statt manuellem Pull (der Kanal blieb sonst leer, weil niemand das 4-Feld-Formular ausfüllt).
 * DUMM BY DESIGN: reine String-Zuordnung des schon vorliegenden Kontexts, KEIN LLM (Anti-Goodhart). Bewusst NUR
 * für `error` (Präzedenz: Fail-Stub des Self-Steering-Loops, Null-False-Positives) — nicht für Deny/Abort/Restart
 * (das wäre korrektes Verhalten bzw. Dev-Normalfall → würde den Kurator-Kanal vergiften). Mensch kuratiert. Rein/testbar.
 */
export function buildAutoErrorFriction(prompt: string, cwd: string, message: string): FrictionCapture {
  return {
    action: clip(prompt, 140) || 'Chat-Anfrage',
    state: cwd ? `Chat im Ordner: ${cwd}` : 'Chat',
    expected: 'Eine erfolgreiche Antwort.',
    actual: `Fehler: ${clip(message, 300) || '(ohne Meldung)'}`,
    context: 'Auto-erfasst aus einem Fehler (error-Event), error-only.'
  }
}
