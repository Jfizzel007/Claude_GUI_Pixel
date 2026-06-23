// 7.7 (Index-First erzwingen): Stellt den Gehirn-Kontext einer Dashboard-Anfrage zusammen —
// Selbst-Kern (app-brain/core.md, immer) + Projekt-Index (vault/index.md, gekürzt) als „Karte
// zuerst" (Memory-Store-Muster: erst der Index, dann gezielt 1–3 Seiten öffnen, nie alles laden).
// 7.19: Der Projekt-Index ist jetzt der des GEWÄHLTEN Ordners (cwd), nicht mehr fix der GUI-eigene.
// PURE (kein FS/Electron; `path` nur für Pfad-Mathematik) -> ohne SDK/FS testbar; FS-Zugriffe leben in ipc.ts.
import { join } from 'path'
import type { BrainEntry, BrainHealth, LessonCandidate } from '../shared/agent'

/**
 * BUDGET (kein technisches Limit): so viele Zeichen Index-Karte hängt `composeBrainContext` pro Anfrage in
 * den Kontext. Trade-off = Kontext-Platz/Rausch vs. Abdeckung. Auf Max-Abo (kein Token-Preis) ist ein etwas
 * größerer Wert günstig → 2026-06-21 von 12k auf **16k** angehoben (passt den ~14k-Index unter Cap). NICHT
 * unbegrenzt machen (sonst frisst die Karte echten Kontext) — `/dream` hält sie schlank. Überschreitet der
 * Index den Wert doch, kappt `capIndexToBudget` relevanz-/positions-/header-bewusst (nicht blind das Letzte).
 */
export const INDEX_MAX_CHARS = 16000

/** Query → Suchbegriffe (klein, ≥3 Zeichen, dedupe, gekappt). Leer/fehlend → keine Begriffe (Recency-Modus). */
export function queryTerms(query?: string): string[] {
  if (!query) return []
  const seen = new Set<string>()
  for (const m of query.toLowerCase().matchAll(/[a-z0-9äöüß]{3,}/g)) {
    seen.add(m[0])
    if (seen.size >= 16) break
  }
  return [...seen]
}

/**
 * Kappt eine Index-Karte auf `maxChars`, OHNE blind das Positionell-Letzte zu verwerfen:
 * - **Strukturzeilen** (Überschriften/Leerzeilen/Prosa, also Nicht-Bullets) bleiben IMMER erhalten → die Karte
 *   bleibt als Karte lesbar (man sieht, welche Sektionen es gibt).
 * - **Bullet-Zeilen** (`- …`) werden gewichtet: mit `query` nach Begriffs-Überlappung (Relevanz), ohne `query`
 *   nach Position (frühere Zeilen zuerst → der Schnitt verliert hinten statt „irgendwo"; das ist nicht
 *   zwingend „neueste", solange der Index nicht konsequent Neues-oben pflegt). Höchste zuerst, bis Budget voll.
 * - Ausgabe in **Original-Reihenfolge** (Sektionen bleiben gruppiert) + Kürzungs-Marker.
 * Reine Funktion (kein FS) → testbar. Liegt der Index unter `maxChars`, kommt er unverändert zurück.
 */
export function capIndexToBudget(index: string, maxChars: number, query?: string): string {
  if (index.length <= maxChars) return index
  const MARKER = '\n\n…(Index gekürzt — Relevanz zur Anfrage zuerst, sonst nach Position)'
  const budget = Math.max(0, maxChars - MARKER.length)
  const lines = index.split('\n')
  const isBullet = (l: string): boolean => /^\s*-\s/.test(l)
  const terms = queryTerms(query)
  const keep = new Array<boolean>(lines.length).fill(false)
  let used = 0
  // 1) Strukturzeilen bevorzugt behalten (sie sind die Karte) — ABER gegen das Budget, sonst sprengt ein
  //    prosa-lastiger (Fremd-)Index den Schnitt (Reviewer-Befund: Σ Struktur > Budget ⇒ Output > maxChars).
  for (let i = 0; i < lines.length; i++) {
    if (!isBullet(lines[i])) {
      const len = lines[i].length + 1
      if (used + len <= budget) {
        keep[i] = true
        used += len
      }
    }
  }
  // 2) Bullets nach Score (Relevanz bzw. Recency) gierig aufnehmen, solange Budget reicht.
  const bullets = lines
    .map((line, i) => ({ i, len: line.length + 1, score: scoreBullet(line, terms) }))
    .filter((_, i) => isBullet(lines[i]))
    .sort((a, b) => b.score - a.score || a.i - b.i) // Score desc, dann früher (= aktueller) zuerst
  for (const b of bullets) {
    if (used + b.len <= budget) {
      keep[b.i] = true
      used += b.len
    }
  }
  const kept = lines.filter((_, i) => keep[i]).join('\n').trimEnd()
  // Notfall (z. B. eine einzelne Monster-Zeile > Budget): line-aware Präfix, damit nie alles wegfällt.
  if (!kept) {
    const head = index.slice(0, budget)
    const lastNl = head.lastIndexOf('\n')
    return (lastNl > 0 ? head.slice(0, lastNl) : head) + MARKER
  }
  return kept + MARKER
}

/** Bullet-Score: mit Begriffen = Anzahl distinkter Treffer (Relevanz); ohne = 0 (Recency via Positions-Tie-Break). */
function scoreBullet(line: string, terms: string[]): number {
  if (!terms.length) return 0
  const lower = line.toLowerCase()
  let hits = 0
  for (const t of terms) if (lower.includes(t)) hits++
  return hits
}

/**
 * 7.20: eine Gehirn-Schicht im „Index zuerst"-Kontext. Mehrere Schichten erlauben das projektübergreifende
 * (globale) Gehirn UND das Projekt-Gehirn nebeneinander — jede mit eigener Karte + Wurzel-Pointer.
 */
export interface BrainLayer {
  title: string // z. B. „Globales Gehirn (projektübergreifend)" / „Projekt-Gehirn"
  index: string // Index-Text (Karte) der Schicht
  root?: string // absolute Wurzel der index.md → gezieltes Read der Einzelseiten
  planPath?: string // optionaler PLAN-Pointer (nur Projekt-Schicht, 7.19)
}

/**
 * Setzt den Gehirn-Kontext zusammen: Selbst-Kern (immer, falls vorhanden) + N „Index zuerst"-Schichten.
 * Leere Schichten werden weggelassen (kein leerer Block, kein loser Trenner). Jede Schicht wird gegen
 * `INDEX_MAX_CHARS` gekappt (`capIndexToBudget`). Optionales `query` → relevanz-bewusste Kappung (sonst
 * recency). Reihenfolge der `layers` = Reihenfolge im Kontext.
 */
export function composeBrainContext(
  core: string,
  layers: BrainLayer[],
  query?: string,
  audience: 'chat' | 'autonomous' = 'chat'
): string {
  const parts: string[] = []

  const trimmedCore = core.trim()
  if (trimmedCore) parts.push(trimmedCore)

  for (const layer of layers) {
    const idx = layer.index.trim()
    if (!idx) continue
    // Relevanz-/recency-/header-bewusst kappen (statt blindem Präfix-slice) → das Wichtigste/Aktuellste überlebt.
    const capped = capIndexToBudget(idx, INDEX_MAX_CHARS, query)
    if (audience === 'autonomous') {
      // Unbeaufsichtigte, auto-anwendende Rolle (Self-Steering-Decider): NUR die Karte als schwaches
      // Orientierungs-Signal — KEINE „öffne die Seite per Read"-Einladung und kein Pfad-Wegweiser (rootHint).
      // Ein amputierter Imperativ ohne den qualifizierenden Body wäre für sie gefährlicher als der Body; die
      // maßgeblichen, load-bearing Regeln stehen im immer geladenen Selbst-Kern, nicht in einer evtl. gezogenen
      // Lesson. (Entzieht die Einladung, nicht die Erreichbarkeit — der Tail wird per Eval gemessen.)
      parts.push(
        `## ${layer.title} — nur Orientierung\n` +
          `Diese Seiten EXISTIEREN (schwaches Signal, hier NICHT auflösen — kein Read). Keine Regel; maßgeblich ` +
          `ist der Selbst-Kern oben.\n\n${capped}`
      )
      continue
    }
    const rootHint = layer.root
      ? ` Wurzel: \`${layer.root}\` — eine Seite gezielt per Read öffnen, z. B. \`${layer.root}/<slug>.md\`.`
      : ''
    const planHint = layer.planPath ? ` Projekt-PLAN: \`${layer.planPath}\` — bei Bedarf per Read öffnen.` : ''
    parts.push(
      `## ${layer.title} — Index zuerst\n` +
        `KARTE. Bei Wissensfragen ZUERST hier schauen, dann nur die 1–3 relevanten Seiten öffnen (Read) — ` +
        `nie alles laden.${rootHint}${planHint}\n\n${capped}`
    )
  }

  return parts.join('\n\n---\n\n')
}

/** 7.19: Welches Projekt-Gehirn für ein cwd? `exists` wird injiziert → rein/testbar (kein FS in brain.ts). */
export interface ProjectBrainChoice {
  vaultDir: string // Wurzel des cwd-eigenen Vaults ('' = keiner im cwd)
  planPath: string // PLAN.md des cwd ('' = keine)
  useGuiFallback: boolean // true → Aufrufer nutzt das GUI-eigene Gehirn (Heimatbasis, nur ohne Ordnerwahl)
}

/**
 * Entscheidet das Projekt-Gehirn für den aktuellen Arbeitsordner. Reihenfolge:
 * 1. `<cwd>/vault/index.md` vorhanden → dieses (+ `<cwd>/PLAN.md` als Pointer, falls da).
 * 2. sonst, wenn `cwd === home` (kein Ordner gewählt = Default) → GUI-eigenes Gehirn als Heimatbasis.
 * 3. sonst (gewählter Fremd-Ordner OHNE Vault) → keiner (nur Selbst-Kern + CLAUDE.md via SDK).
 * Rein/testbar — `exists(absPath) -> boolean` wird injiziert.
 */
export function resolveProjectBrain(
  cwd: string,
  home: string,
  exists: (absPath: string) => boolean
): ProjectBrainChoice {
  const vaultDir = join(cwd, 'vault')
  if (exists(join(vaultDir, 'index.md'))) {
    const planPath = join(cwd, 'PLAN.md')
    return { vaultDir, planPath: exists(planPath) ? planPath : '', useGuiFallback: false }
  }
  return { vaultDir: '', planPath: '', useGuiFallback: cwd === home }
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

// ── 7.22: agent-native globale Lesson („merke_global") — pure Builder ─────────
// Schreibt eine PROJEKTÜBERGREIFENDE Lesson ins zentrale Selbst-Gehirn (app-brain/lessons). Pure (Inhalt +
// Pfad + Index-Zeile); die FS-IO lebt in gehirn-tools.ts. Vervollständigt den 7.20-Schreib-Kreis self-service.

/**
 * 7.22: relativer Dateiname einer globalen Lesson (Slug aus Titel). `<slug>.md` — kein Pfad-Ausbruch (slugify).
 * `index` ist RESERVIERT (der kuratierte globale Index `index.md`) → auf `index-lesson` umgelenkt, damit eine
 * Lesson den Index niemals überschreibt (stiller Datenverlust).
 */
export function globalLessonRelPath(title: string): string {
  const s = slugify(title)
  return `${s === 'index' ? 'index-lesson' : s}.md`
}

/**
 * Verhindert das stille Überschreiben einer FREMDEN Lesson, wenn zwei VERSCHIEDENE Titel auf denselben (auf 48
 * Zeichen gekappten) Slug kollidieren: existiert `<slug>.md` bereits mit einem ANDEREN Titel (H1), wird auf
 * `<slug>-2.md`, `-3.md`, … ausgewichen. GLEICHER Titel → derselbe Pfad (gewollte Aktualisierung, idempotent).
 * Rein: `exists(rel)` + `readTitle(rel)` (H1 der existierenden Datei, sonst undefined) werden injiziert (kein FS).
 * Behebt den `writeGlobalLesson`-Clobber (Cross-Check-Befund 2026-06-21: Body still verloren, Index lügt).
 */
export function resolveNonClobberRel(
  baseRel: string,
  title: string,
  exists: (rel: string) => boolean,
  readTitle: (rel: string) => string | undefined
): string {
  if (!exists(baseRel) || readTitle(baseRel) === title) return baseRel
  for (let n = 2; n < 1000; n++) {
    const rel = baseRel.replace(/\.md$/, `-${n}.md`)
    if (!exists(rel) || readTitle(rel) === title) return rel
  }
  return baseRel // praktisch unerreichbar (1000 Kollisionen) → lieber Update als Endlos
}

/** 7.22c: Markdown-Dokument einer Lesson — Frontmatter `area` + `tags` + H1 + Body + Index-Verknüpfung. Pure. */
export function buildLessonDoc(p: { title: string; body: string; area?: string; tags?: string[] }): string {
  const area = (p.area && p.area.trim()) || 'general'
  const tags = p.tags && p.tags.length > 0 ? p.tags : ['lesson']
  return [
    '---',
    `area: ${area}`,
    `tags: [${tags.join(', ')}]`,
    '---',
    '',
    `# ${p.title.trim()}`,
    '',
    p.body.trim(),
    '',
    'Verknüpft: [[index]]',
    ''
  ].join('\n')
}

/** 7.22: Markdown einer GLOBALEN Lesson (Tags markieren sie als projektübergreifend). Pure. */
export function buildGlobalLesson(p: { title: string; body: string; area?: string }): string {
  return buildLessonDoc({ ...p, tags: ['global', 'merke_global'] })
}

/**
 * 7.22c: Lesson-Vorschläge aus der LLM-Extraktion robust parsen. Erwartet ein JSON-Array (ggf. in Prosa/
 * Code-Fences eingebettet) — zieht `[ … ]` heraus, validiert jeden Eintrag (title+body Pflicht, area/scope
 * mit Default), kappt auf `max`. Ungültig/leer → []. Pure/testbar.
 */
export function parseLessonCandidates(text: string, max = 2): LessonCandidate[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start === -1 || end === -1 || end < start) return []
  let arr: unknown
  try {
    arr = JSON.parse(text.slice(start, end + 1))
  } catch {
    return []
  }
  if (!Array.isArray(arr)) return []
  const out: LessonCandidate[] = []
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue
    const o = it as Record<string, unknown>
    const title = typeof o.title === 'string' ? o.title.trim() : ''
    const body = typeof o.body === 'string' ? o.body.trim() : ''
    if (!title || !body) continue
    const area = typeof o.area === 'string' && o.area.trim() ? o.area.trim() : 'general'
    const scope = o.scope === 'global' ? 'global' : 'project'
    out.push({ title, body, area, scope })
    if (out.length >= max) break
  }
  return out
}

/**
 * 7.22: Bullet-Zeile `- [[slug]] — hook` zum globalen Lessons-Index hinzufügen. **Idempotent**: ist `[[slug]]`
 * schon enthalten, bleibt der Index unverändert (kein Doppel-Eintrag). Sonst am Ende anhängen. Pure/testbar.
 */
export function appendGlobalIndexLine(existingIndex: string, slug: string, hook: string): string {
  if (existingIndex.includes(`[[${slug}]]`)) return existingIndex
  const bullet = `- [[${slug}]]${hook.trim() ? ` — ${hook.trim()}` : ''}`
  const base = existingIndex.replace(/\s*$/, '')
  return base ? `${base}\n${bullet}\n` : `${bullet}\n`
}

/**
 * 7.22b: Notiz (`note`) für den Fehler-Stub eines gescheiterten Self-Steering-Laufs — der Abbruchgrund plus
 * (optional) die gescheiterten Schritt-Titel = das Fehlermuster (Lerngrundlage fürs `/dream`). Pure/testbar.
 */
/**
 * 7.26b: Gehirn-Index-Zeilen `- [[slug]] — hook` → strukturierte Einträge (für den Idle-Erinnerungs-Hinweis).
 * Robust: nimmt jede Aufzählungszeile mit `[[…]]`, trennt einen optionalen Hook (führendes —/–/-) ab; Zeilen
 * ohne Wikilink (Überschriften, Prosa) werden ignoriert. Slugs werden dedupliziert (erster gewinnt). Pure/testbar.
 */
export function parseBrainIndexEntries(text: string): BrainEntry[] {
  const out: BrainEntry[] = []
  const seen = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*[-*]\s*\[\[([^\]]+)\]\]\s*(.*)$/.exec(raw)
    if (!m) continue
    const slug = m[1].trim()
    if (!slug || seen.has(slug)) continue
    seen.add(slug)
    out.push({ slug, hook: m[2].trim().replace(/^[—–-]\s*/, '') })
  }
  return out
}

/**
 * Gehirn-Gesundheit (Beobachtbarkeit): passive, DUMME (kein LLM) Frühwarn-Kennzahlen über einen Lessons-Index.
 * Macht aus dokumentierten Invarianten beobachtete — die Selbst-Diagnose hängt sonst daran, dass ein Mensch
 * einen Cross-Check startet. Rein/testbar; FS (Index lesen, Dateien listen) lebt im Aufrufer.
 * - `truncatedChars`: wie viel der Karte pro Anfrage gekappt wird (`capIndexToBudget`-Druck; >0 = `/dream` fällig).
 * - `lyingBullets`: `[[…slug]]` im Index, aber `slug.md` fehlt → die Karte verweist auf eine nicht existente Seite.
 * - `orphanLessons`: `slug.md` existiert, aber KEIN Index-Eintrag → Dunkelmaterie (wird nie retrievt).
 * `linkPrefix`: Projekt-Index verlinkt `lessons/<slug>` (Prefix), das globale Gehirn `slug` bar (Prefix '').
 * (Typ `BrainHealth` in shared/agent.ts — eine Quelle für Main + Renderer.)
 */
export function computeBrainHealth(
  indexText: string,
  lessonSlugs: string[],
  maxChars: number,
  linkPrefix = ''
): BrainHealth {
  const referenced = parseBrainIndexEntries(indexText)
    .map((e) => e.slug)
    .filter((s) => (linkPrefix ? s.startsWith(linkPrefix) : !s.includes('/')))
    .map((s) => (linkPrefix ? s.slice(linkPrefix.length) : s))
  const refSet = new Set(referenced)
  const fileSet = new Set(lessonSlugs)
  return {
    indexChars: indexText.length,
    maxChars,
    truncatedChars: Math.max(0, indexText.length - maxChars),
    referenced: refSet.size,
    lessonFiles: fileSet.size,
    lyingBullets: [...refSet].filter((s) => !fileSet.has(s)).sort(),
    orphanLessons: [...fileSet].filter((s) => !refSet.has(s)).sort()
  }
}

/** Fehler-Notiz aus Abbruchgrund und gescheiterten Schritt-Titeln — Lerngrundlage für den Fehler-Stub. */
export function buildFailNote(reason: string | undefined, failedStepTitles: string[]): string {
  const parts: string[] = []
  if (reason && reason.trim()) parts.push(reason.trim())
  if (failedStepTitles.length > 0) parts.push('Gescheiterte Schritte: ' + failedStepTitles.join('; '))
  return parts.join(' — ') || 'Kein Schritt verifiziert.'
}
