// In-process-MCP „gehirn" für den Chat-Agenten: eine PROJEKTÜBERGREIFENDE Lesson ins zentrale Selbst-Gehirn
// (app-brain/lessons/) schreiben — „merk dir das projektübergreifend". Vervollständigt den 7.20-Schreib-Kreis
// (danach in JEDEM Projekt als „Index zuerst"-Karte verfügbar). Schreibt im Main-Prozess (kein Agent-Bash).
// SDK + zod sind ESM-only → NICHT statisch importieren (ERR_REQUIRE_ESM im CJS-Main); dynamischer import().
import * as fs from 'fs'
import * as path from 'path'
import { appendGlobalIndexLine, buildGlobalLesson, globalLessonRelPath, resolveNonClobberRel } from './brain'
import { parseTitle } from './vault'

/** SCHREIBENDE Gehirn-Tools → Renderer-Prompt wie Write/Edit (Mensch kuratiert das Gedächtnis). */
export const GEHIRN_GATED_IDS = ['mcp__gehirn__merke_global']
/** READ-ONLY Gehirn-Tools → auto-allow (Lese-Hälfte der Memory-Doktrin; ändert nie etwas). */
export const GEHIRN_READONLY_IDS = ['mcp__gehirn__recall']
/** Alle Tool-IDs (Werkzeuge-Schalter + Katalog). */
export const GEHIRN_TOOL_IDS = [...GEHIRN_GATED_IDS, ...GEHIRN_READONLY_IDS]

/** Anzeige-Katalog für die Werkzeuge-Ansicht (3.1) — echt schaltbar (canUseTool prüft disabledTools). */
export const GEHIRN_TOOL_CATALOG: { id: string; label: string; description: string }[] = [
  {
    id: 'mcp__gehirn__merke_global',
    label: 'Gehirn: global merken',
    description:
      'Projektübergreifende Lesson ins zentrale Selbst-Gehirn (app-brain/lessons) schreiben — danach in JEDEM Projekt verfügbar.'
  },
  {
    id: 'mcp__gehirn__recall',
    label: 'Gehirn: gezielt abrufen',
    description:
      'Sucht Stichworte in globalen Lessons + Projekt-vault und liefert die relevantesten Seiten mit Fundstellen (read-only, deterministisch — Memory-Store-Muster statt Voll-Dump).'
  }
]

export interface GlobalLessonInput {
  title: string
  body: string
  area?: string
  hook?: string
}

/**
 * 7.22 (thin IO, testbar): schreibt die Lesson-Datei nach `lessonsDir/<slug>.md` und ergänzt `index.md`
 * idempotent. Legt den Ordner + (falls fehlend) einen Index-Header an. Gibt den relativen Dateinamen zurück.
 */
export function writeGlobalLesson(lessonsDir: string, a: GlobalLessonInput): { rel: string } {
  fs.mkdirSync(lessonsDir, { recursive: true })
  // Anti-Clobber: kollidieren zwei VERSCHIEDENE Titel auf denselben (48-Zeichen-gekappten) Slug, weiche auf ein
  // Suffix aus, statt die fremde Lesson still zu überschreiben (Cross-Check-Befund). Gleicher Titel → Update.
  const rel = resolveNonClobberRel(
    globalLessonRelPath(a.title),
    a.title.trim(),
    (r) => fs.existsSync(path.join(lessonsDir, r)),
    (r) => {
      try {
        return parseTitle(fs.readFileSync(path.join(lessonsDir, r), 'utf8'))
      } catch {
        return undefined
      }
    }
  )
  fs.writeFileSync(path.join(lessonsDir, rel), buildGlobalLesson(a), 'utf8')

  const indexPath = path.join(lessonsDir, 'index.md')
  let index = ''
  try {
    index = fs.readFileSync(indexPath, 'utf8')
  } catch {
    index = '# Globales Gehirn — projektübergreifende Lessons\n'
  }
  const slug = rel.replace(/\.md$/, '')
  fs.writeFileSync(indexPath, appendGlobalIndexLine(index, slug, a.hook ?? a.title), 'utf8')
  return { rel }
}

// ── recall: die LESE-Hälfte der Memory-Doktrin (rein + testbar; IO dünn in collectRecallPages) ────────
// Cross-Check-Befund 2026-06-23 #4: `merke_global` schreibt, aber nichts zieht gezielt Wissen — die
// Pull-Hälfte fehlte. Deterministisches Scoring (kein LLM, kein Embedding): Term-Treffer im Text,
// Titel-/Dateinamen-Treffer wiegen mehr. Chat-only (der gehirn-MCP hängt nur am Chat), read-only.

/** Eine durchsuchbare Gehirn-Seite (Schicht global = app-brain/lessons, projekt = <cwd>/vault). */
export interface RecallPage {
  rel: string // relativer Pfad (Anzeige)
  layer: 'global' | 'projekt'
  text: string
}

/** Ein Treffer: Seite + Score + bis zu 2 Fundstellen-Zeilen. */
export interface RecallHit {
  rel: string
  layer: 'global' | 'projekt'
  score: number
  lines: string[]
}

/** Query → Suchterme (lowercased, ≥2 Zeichen, dedupliziert, gekappt). */
export function recallTerms(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/[^a-zä-üß0-9_-]+/i).filter((t) => t.length >= 2))].slice(0, 8)
}

/** Pure: Seiten gegen die Query scoren → Top-`top` Treffer mit Fundstellen. Keine Treffer → []. */
export function recallResults(query: string, pages: readonly RecallPage[], top = 3): RecallHit[] {
  const terms = recallTerms(query)
  if (terms.length === 0) return []
  const hits: RecallHit[] = []
  for (const p of pages) {
    const lower = p.text.toLowerCase()
    const firstLine = (p.text.split('\n', 1)[0] ?? '').toLowerCase()
    const relLower = p.rel.toLowerCase()
    let score = 0
    for (const t of terms) {
      let n = 0
      for (let i = lower.indexOf(t); i !== -1 && n < 5; i = lower.indexOf(t, i + t.length)) n++ // Kappung: Spam zählt nicht endlos
      score += n
      if (firstLine.includes(t)) score += 3 // Titel-Treffer wiegen
      if (relLower.includes(t)) score += 2 // Dateiname/Slug-Treffer wiegen
    }
    if (score === 0) continue
    const lines = p.text
      .split('\n')
      .filter((l) => {
        const ll = l.toLowerCase()
        return terms.some((t) => ll.includes(t))
      })
      .slice(0, 2)
      .map((l) => (l.trim().length > 160 ? l.trim().slice(0, 157) + '…' : l.trim()))
    hits.push({ rel: p.rel, layer: p.layer, score, lines })
  }
  hits.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel))
  return hits.slice(0, top)
}

/** Pure: Tool-Antwort formatieren — Treffer mit Schicht/Pfad/Fundstellen; ehrlich bei „nichts". */
export function formatRecall(query: string, hits: readonly RecallHit[]): string {
  if (hits.length === 0) {
    return `Kein Treffer im Gehirn für „${query}" — das heißt NICHT, dass es das Wissen nicht gibt (andere Wortwahl versuchen, oder es ist schlicht noch nicht notiert).`
  }
  const parts = hits.map((h) => {
    const head = `• [${h.layer}] ${h.rel} (Score ${h.score})`
    return h.lines.length > 0 ? `${head}\n  ${h.lines.join('\n  ')}` : head
  })
  return `Gehirn-Treffer für „${query}" (relevanteste zuerst — bei Bedarf die Seite per Read öffnen):\n${parts.join('\n')}`
}

/**
 * Dünne IO: durchsuchbare Seiten einsammeln — globale Lessons (flach) + Projekt-vault (rekursiv, ohne
 * versteckte Ordner). Bounded: max. `cap` Dateien, je Datei die ersten 20k Zeichen. Fehler → Schicht leer.
 */
export function collectRecallPages(lessonsDir: string, projectVaultDir: string | null, cap = 400): RecallPage[] {
  const pages: RecallPage[] = []
  const readCapped = (p: string): string | null => {
    try {
      return fs.readFileSync(p, 'utf8').slice(0, 20000)
    } catch {
      return null
    }
  }
  try {
    for (const f of fs.readdirSync(lessonsDir)) {
      if (!f.endsWith('.md') || pages.length >= cap) continue
      const text = readCapped(path.join(lessonsDir, f))
      if (text !== null) pages.push({ rel: `app-brain/lessons/${f}`, layer: 'global', text })
    }
  } catch {
    // globale Schicht fehlt → nur Projekt
  }
  if (projectVaultDir) {
    const walk = (dir: string, rel: string): void => {
      let entries: fs.Dirent[]
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const e of entries) {
        if (pages.length >= cap || e.name.startsWith('.')) continue
        const abs = path.join(dir, e.name)
        const r = rel ? `${rel}/${e.name}` : e.name
        if (e.isDirectory()) walk(abs, r)
        else if (e.name.endsWith('.md')) {
          const text = readCapped(abs)
          if (text !== null) pages.push({ rel: `vault/${r}`, layer: 'projekt', text })
        }
      }
    }
    walk(projectVaultDir, '')
  }
  return pages
}

type ToolText = { content: Array<{ type: 'text'; text: string }> }
const txt = (s: string): ToolText => ({ content: [{ type: 'text', text: s }] })

/**
 * Baut den in-process-MCP-Server „gehirn". `lessonsDir` = `app-brain/lessons` des GUI-Repos (immer geladen,
 * 7.20); `projectVaultDir` (optional) = `<cwd>/vault` des aktiven Projekts für `recall` (null/fehlend =
 * nur globale Schicht). Async, weil SDK + zod dynamisch importiert werden (ESM-only).
 */
export async function createGehirnMcp(lessonsDir: string, projectVaultDir: string | null = null): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  const { z } = await import('zod')
  return createSdkMcpServer({
    name: 'gehirn',
    version: '1.0.0',
    tools: [
      tool(
        'recall',
        'Ruft GEZIELT Wissen aus dem Gehirn ab (globale app-brain-Lessons + Projekt-vault): liefert die ' +
          'relevantesten Seiten mit Fundstellen — Memory-Store-Muster statt Voll-Dump; bei Bedarf danach die ' +
          'Seite per Read öffnen. Read-only, deterministisch. query = Stichworte (z. B. „node-pty windows build").',
        { query: z.string() },
        async (a): Promise<ToolText> => {
          const query = (a.query ?? '').trim()
          if (query === '') return txt('Leere Suchanfrage — bitte Stichworte angeben.')
          const pages = collectRecallPages(lessonsDir, projectVaultDir)
          return txt(formatRecall(query, recallResults(query, pages)))
        }
      ),
      tool(
        'merke_global',
        'Merkt sich eine PROJEKTÜBERGREIFENDE Lesson im zentralen Selbst-Gehirn (app-brain/lessons) — danach in ' +
          'JEDEM Projekt als „Index zuerst"-Karte verfügbar. NUR für allgemeingültige Erkenntnisse — ' +
          'projektspezifisches gehört ins jeweilige vault/. title = kurzer Titel; body = die Lesson (Markdown); ' +
          'area = ui|engine|art|training|infra|general; hook = Einzeiler für den Index.',
        {
          title: z.string(),
          body: z.string(),
          area: z.string().optional(),
          hook: z.string().optional()
        },
        async (a): Promise<ToolText> => {
          const { rel } = writeGlobalLesson(lessonsDir, a)
          return txt(`Global gemerkt: app-brain/lessons/${rel} (+ Index). In jedem Projekt verfügbar.`)
        }
      )
    ]
  })
}
