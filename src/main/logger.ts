// 7.31a: schlankes, rotierendes Diagnose-Logging (JSONL) — KEIN Electron-Import (nur fs/path; der Pfad kommt
// als Parameter → vitest-testbar). Eine Zeile = ein JSON-Objekt {ts,level,msg,…meta}. Rotation hält den Ordner
// klein (max. N Dateien à M Bytes). Logging ist IMMER best-effort: ein Schreibfehler darf den Lauf nie stören.
import * as fs from 'fs'
import * as path from 'path'
import type { LogLevel } from '../shared/agent'

export type { LogLevel }

export interface Logger {
  log: (level: LogLevel, msg: string, meta?: Record<string, unknown>) => void
  file: string
}

/** Pro Logdatei (Bytes), bevor rotiert wird. */
export const MAX_LOG_BYTES = 1_000_000 // 1 MB
/** Wie viele Dateien behalten werden (app.log + app.log.1 + app.log.2). */
export const MAX_LOG_FILES = 3

/** Eine JSONL-Logzeile bauen. Reservierte Felder (ts/level/msg) gewinnen vor gleichnamigen meta-Feldern. Rein. */
export function formatLine(ts: string, level: LogLevel, msg: string, meta?: Record<string, unknown>): string {
  const obj: Record<string, unknown> = {}
  if (meta) for (const [k, v] of Object.entries(meta)) obj[k] = v
  obj.ts = ts
  obj.level = level
  obj.msg = msg
  return JSON.stringify(obj) + '\n'
}

/** Soll vor dem nächsten Schreiben rotiert werden? (Nur wenn die Datei sonst das Limit überschritte.) Rein. */
export function shouldRotate(currentSize: number, addBytes: number, max = MAX_LOG_BYTES): boolean {
  return currentSize > 0 && currentSize + addBytes > max
}

/**
 * Logger mit Rotation. `dir` = Ordner für `app.log`. Bei Überlauf: app.log.(n-1) → .n … app.log → .1, dann
 * frisch weiterschreiben (alte .MAX wird überschrieben → beschränkter Platz). Alle FS-Fehler werden geschluckt.
 */
export function createLogger(dir: string, maxBytes = MAX_LOG_BYTES, maxFiles = MAX_LOG_FILES): Logger {
  const file = path.join(dir, 'app.log')
  const rotate = (): void => {
    for (let i = maxFiles - 1; i >= 1; i--) {
      const src = i === 1 ? file : `${file}.${i - 1}`
      const dst = `${file}.${i}`
      try {
        if (fs.existsSync(src)) fs.renameSync(src, dst)
      } catch {
        // einzelne Rotation darf nicht stören
      }
    }
  }
  const log = (level: LogLevel, msg: string, meta?: Record<string, unknown>): void => {
    try {
      fs.mkdirSync(dir, { recursive: true })
      const line = formatLine(new Date().toISOString(), level, msg, meta)
      let size = 0
      try {
        size = fs.statSync(file).size
      } catch {
        // Datei existiert noch nicht
      }
      if (shouldRotate(size, Buffer.byteLength(line), maxBytes)) rotate()
      fs.appendFileSync(file, line)
    } catch {
      // Logging ist best-effort — nie den Aufrufer stören.
    }
  }
  return { log, file }
}

// ── Prozessweiter Singleton (in main/index.ts einmal initialisiert; überall via `log()` nutzbar) ──
let singleton: Logger | null = null
/** Einmalig im Hauptprozess aufrufen (mit app.getPath('logs')). */
export function initLogger(dir: string): Logger {
  singleton = createLogger(dir)
  return singleton
}
/** Best-effort-Log über den Singleton (no-op, falls nicht initialisiert). */
export function log(level: LogLevel, msg: string, meta?: Record<string, unknown>): void {
  singleton?.log(level, msg, meta)
}
/** Pfad der aktiven Logdatei ('' wenn nicht initialisiert) — für „Log öffnen"-Aktionen. */
export function logFilePath(): string {
  return singleton?.file ?? ''
}
