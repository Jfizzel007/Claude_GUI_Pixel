// In-process-MCP „gehirn" für den Chat-Agenten: eine PROJEKTÜBERGREIFENDE Lesson ins zentrale Selbst-Gehirn
// (app-brain/lessons/) schreiben — „merk dir das projektübergreifend". Vervollständigt den 7.20-Schreib-Kreis
// (danach in JEDEM Projekt als „Index zuerst"-Karte verfügbar). Schreibt im Main-Prozess (kein Agent-Bash).
// SDK + zod sind ESM-only → NICHT statisch importieren (ERR_REQUIRE_ESM im CJS-Main); dynamischer import().
import * as fs from 'fs'
import * as path from 'path'
import { appendGlobalIndexLine, buildGlobalLesson, globalLessonRelPath, resolveNonClobberRel } from './brain'
import { parseTitle } from './vault'

/** Tool-IDs (Auto-Erlauben im Permission-Flow + Werkzeuge-Schalter). */
export const GEHIRN_TOOL_IDS = ['mcp__gehirn__merke_global']

/** Anzeige-Katalog für die Werkzeuge-Ansicht (3.1) — echt schaltbar (canUseTool prüft disabledTools). */
export const GEHIRN_TOOL_CATALOG: { id: string; label: string; description: string }[] = [
  {
    id: 'mcp__gehirn__merke_global',
    label: 'Gehirn: global merken',
    description:
      'Projektübergreifende Lesson ins zentrale Selbst-Gehirn (app-brain/lessons) schreiben — danach in JEDEM Projekt verfügbar.'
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

type ToolText = { content: Array<{ type: 'text'; text: string }> }
const txt = (s: string): ToolText => ({ content: [{ type: 'text', text: s }] })

/**
 * Baut den in-process-MCP-Server „gehirn". `lessonsDir` = `app-brain/lessons` des GUI-Repos (immer geladen,
 * 7.20). Async, weil SDK + zod dynamisch importiert werden (ESM-only).
 */
export async function createGehirnMcp(lessonsDir: string): Promise<unknown> {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk')
  const { z } = await import('zod')
  return createSdkMcpServer({
    name: 'gehirn',
    version: '1.0.0',
    tools: [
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
