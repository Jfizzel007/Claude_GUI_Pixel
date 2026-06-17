// Sprechblasen (5.4): kurze Kommentare des Charakters zu Zustands-Übergängen.
// REINE Logik (ohne React/Timer) -> ohne UI testbar. Der Hook `useSpeechBubble` setzt nur Timer
// drumherum. Drosselung verhindert die „Blasen-Flut" bei vielen schnellen Events (PLAN-Probe 5.4).

import type { CharacterState } from './types'
import type { Mood } from './mood-state'

/** Text-Pool je Zustand (zufällig gewählt für Abwechslung). `idle` schweigt. */
export const BUBBLE_LINES: Partial<Record<CharacterState, readonly string[]>> = {
  think: ['Hmm…', 'Lass mich überlegen…', 'Moment mal…'],
  read: ['Ich les mal nach…', 'Mal sehen…', 'Wo steht das…'],
  write: ['Schreib schon…', 'Notiere…', 'Tipp, tipp…'],
  tool: ['Moment, ich werkel…', 'Brrzzt!', 'Gleich fertig…'],
  success: ['Fertig!', 'Tada!', 'Läuft!'],
  failure: ['Ups…', 'Mist…', 'Hoppla…']
}

/**
 * 7.26a: Text-Pool je STIMMUNG (worried/happy). `neutral` schweigt (kein Eintrag). Eine Stimmungs-Blase
 * erscheint nur beim WECHSEL in die Stimmung (selten, daher drosselungs-frei wie die Endzustände).
 */
export const MOOD_BUBBLE_LINES: Partial<Record<Mood, readonly string[]>> = {
  worried: ['Mehrere Fehlschläge… lass uns kurz durchatmen.', 'Hmm, das hakt gerade. Schritt zurück?', 'Puh… nochmal in Ruhe.'],
  happy: ['Läuft richtig gut gerade!', 'Eine Erfolgssträhne — weiter so!', 'Sauber, das sitzt.']
}

/** Wählt eine Stimmungs-Zeile (analog `lineFor`). `null`, wenn die Stimmung keinen Pool hat (`neutral`). */
export function moodLineFor(mood: Mood, r: number): string | null {
  const pool = MOOD_BUBBLE_LINES[mood]
  if (!pool || pool.length === 0) return null
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor(r * pool.length)))
  return pool[i]
}

/** Frühestens so oft (ms) darf eine NEUE Blase erscheinen (Drosselung gegen Flut). */
export const THROTTLE_MS = 1600
/** So lange (ms) bleibt eine Blase sichtbar, bevor sie ausgeblendet wird. */
export const HOLD_MS = 2600
/** Dauer (ms) der Ausblend-Animation, bevor der Text entfernt wird. */
export const EXIT_MS = 240

/**
 * Soll bei diesem Zustands-Übergang eine neue Blase erscheinen?
 * - nur bei echtem Wechsel (`next !== prev`)
 * - `idle` schweigt (kein Eintrag in BUBBLE_LINES)
 * - Drosselung: innerhalb THROTTLE_MS keine neue Blase …
 * - … AUSSER bei Endzuständen `success`/`failure` — die dürfen immer sprechen (wichtigste Info).
 */
export function shouldSpeak(
  prev: CharacterState,
  next: CharacterState,
  lastShownAtMs: number,
  nowMs: number
): boolean {
  if (next === prev) return false
  if (!(next in BUBBLE_LINES)) return false
  const isEnd = next === 'success' || next === 'failure'
  if (!isEnd && nowMs - lastShownAtMs < THROTTLE_MS) return false
  return true
}

/**
 * Wählt eine Zeile für den Zustand. `r` ist eine Zufallszahl in [0,1) (injiziert -> testbar).
 * Liefert `null`, wenn der Zustand keinen Pool hat (z. B. `idle`).
 */
export function lineFor(state: CharacterState, r: number): string | null {
  const pool = BUBBLE_LINES[state]
  if (!pool || pool.length === 0) return null
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor(r * pool.length)))
  return pool[i]
}
