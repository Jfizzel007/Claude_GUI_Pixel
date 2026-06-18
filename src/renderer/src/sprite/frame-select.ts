/** Reine, testbare Funktionen für Frame-Auswahl aus Sprite-Sheet-Daten (5.1). */

import type { SpriteFrame, SpriteSheetData } from './types'

/**
 * Gibt alle Frames für den angegebenen Zustand zurück.
 * Kein passender Tag → leeres Array.
 */
export function tagFrames(data: SpriteSheetData, state: string): SpriteFrame[] {
  const tag = data.meta.frameTags.find((t) => t.name === state)
  if (!tag) return []
  return data.frames.slice(tag.from, tag.to + 1)
}

/**
 * Frames für einen Zustand mit Fallback auf `idle`, wenn der Tag fehlt. Für Sheets, die nur eine
 * idle-Animation haben (z. B. importierte Einzelfiguren wie nun-maid), damit think/read/… nicht
 * leer rendern. Fehlt auch `idle`, kommt das leere Array (kein Crash).
 */
export function framesForState(data: SpriteSheetData, state: string): SpriteFrame[] {
  const f = tagFrames(data, state)
  return f.length > 0 ? f : tagFrames(data, 'idle')
}

/**
 * Wählt den Frame-Index (0-basiert, innerhalb von `frames`) anhand der verstrichenen Zeit.
 * Loop: nach der Gesamtdauer beginnt die Animation von vorne.
 * Leerarray → 0. Gesamtdauer ≤ 0 → 0.
 */
export function selectFrameIndex(frames: SpriteFrame[], elapsedMs: number): number {
  if (frames.length === 0) return 0
  const total = frames.reduce((sum, f) => sum + f.duration, 0)
  if (total <= 0) return 0

  let t = elapsedMs % total
  for (let i = 0; i < frames.length; i++) {
    t -= frames[i].duration
    if (t < 0) return i
  }
  // Numerische Randfall-Absicherung (sollte nie eintreten)
  return frames.length - 1
}
