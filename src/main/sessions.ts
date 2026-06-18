// Chat-Session-Persistenz (7.10): pro Session eine JSON-Datei in einem Ordner. KEIN Electron-Import —
// nur fs/path + Typen aus shared/agent; Pfade als Parameter → vitest-testbar ohne App-Kontext.
// `items` ist OPAK (serialisierter Renderer-Verlauf) — der Hauptprozess reicht es nur durch.
import * as fs from 'fs'
import * as path from 'path'
import type { ChatSession, ChatSessionMeta } from '../shared/agent'

// Pfadsicherheit: die lokale id wird zum Dateinamen → nur unbedenkliche Zeichen erlauben (kein `.`,
// `/`, `\` → kein Traversal, keine versteckten/Doppel-Endungen). Ungültig → null (überspringen/ablehnen).
/** Prüft die Session-ID auf erlaubte Zeichen; gibt null zurück, wenn sie als Dateiname unsicher wäre. */
export function sanitizeSessionId(id: unknown): string | null {
  if (typeof id !== 'string') return null
  return /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null
}

const MAX_TITLE = 200

/** Defensive Validierung eines von Platte/Renderer kommenden Roh-Objekts → ChatSession | null. */
export function parseSession(raw: unknown): ChatSession | null {
  if (typeof raw !== 'object' || raw === null) return null
  const o = raw as Record<string, unknown>
  const id = sanitizeSessionId(o.id)
  if (!id) return null
  if (!Array.isArray(o.items)) return null
  const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
  const session: ChatSession = {
    id,
    title: str(o.title, 'Chat').slice(0, MAX_TITLE),
    createdAt: str(o.createdAt),
    updatedAt: str(o.updatedAt) || str(o.createdAt),
    items: o.items
  }
  if (typeof o.sdkSessionId === 'string' && o.sdkSessionId) session.sdkSessionId = o.sdkSessionId
  if (typeof o.cwd === 'string' && o.cwd) session.cwd = o.cwd
  // 7.30a: Token-/Kosten-Verbrauch defensiv durchreichen (Round-Trip Save→Load → Tokens bleiben erhalten).
  if (typeof o.usage === 'object' && o.usage !== null) {
    const u = o.usage as Record<string, unknown>
    const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    session.usage = { inputTokens: n(u.inputTokens), outputTokens: n(u.outputTokens), costUsd: n(u.costUsd) }
  }
  return session
}

/** Kopf-Daten (ohne `items`) für die Liste. */
export function toMeta(s: ChatSession): ChatSessionMeta {
  const meta: ChatSessionMeta = {
    id: s.id,
    title: s.title,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt
  }
  if (s.sdkSessionId) meta.sdkSessionId = s.sdkSessionId
  if (s.cwd) meta.cwd = s.cwd
  return meta
}

/** Listet alle Sessions (neueste zuerst). Defekte/fremde Dateien werden übersprungen, nie ein Crash. */
export function listSessions(dir: string): ChatSessionMeta[] {
  let names: string[]
  try {
    names = fs.readdirSync(dir)
  } catch {
    return []
  }
  const metas: ChatSessionMeta[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const parsed = parseSession(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')))
      if (parsed) metas.push(toMeta(parsed))
    } catch {
      // defekte Datei überspringen
    }
  }
  // Neueste zuerst (updatedAt absteigend; stabiler Tiebreak über id).
  metas.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : a.id.localeCompare(b.id)))
  return metas
}

/** Lädt eine Session (inkl. Verlauf). Ungültige id / fehlende / defekte Datei → null. */
export function loadSession(dir: string, id: unknown): ChatSession | null {
  const safe = sanitizeSessionId(id)
  if (!safe) return null
  try {
    return parseSession(JSON.parse(fs.readFileSync(path.join(dir, `${safe}.json`), 'utf8')))
  } catch {
    return null
  }
}

/** Speichert/aktualisiert eine Session (legt den Ordner an). Ungültige Daten → kein Schreiben (false). */
export function saveSession(dir: string, raw: unknown): boolean {
  const session = parseSession(raw)
  if (!session) return false
  try {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${session.id}.json`), JSON.stringify(session, null, 2), 'utf8')
    return true
  } catch {
    return false
  }
}

/** Löscht eine Session. Ungültige id / fehlende Datei → still (kein Crash). */
export function deleteSession(dir: string, id: unknown): void {
  const safe = sanitizeSessionId(id)
  if (!safe) return
  try {
    fs.rmSync(path.join(dir, `${safe}.json`), { force: true })
  } catch {
    // bereits weg / nicht löschbar — ignorieren
  }
}
