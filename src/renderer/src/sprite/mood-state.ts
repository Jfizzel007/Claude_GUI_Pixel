// 7.26a: Stimmung der Companion-Figur — REIN/getestet (gleiches Muster wie reduceCharacterState).
// Die Figur spiegelt den Verlauf: Erfolgssträhne → fröhlich, mehrere Fehlschläge in Folge → besorgt,
// sonst neutral. Bewusst NUR aus echten End-Ergebnissen (done/error) abgeleitet — `aborted` (User-Stop)
// ist KEIN Misserfolg und zählt nicht (kein „die Figur ist sauer, weil ich gestoppt habe"). Kein FS/React.
import type { AgentEvent } from '../../../shared/agent'

/** Stimmungs-Zustände der Figur (neben dem Aktivitäts-Zustand CharacterState). */
export type Mood = 'neutral' | 'happy' | 'worried'
/** Verwertbares End-Ergebnis eines Laufs (für die Stimmung). */
export type Outcome = 'success' | 'failure'

/** Ab so vielen Fehlschlägen IN FOLGE wird die Figur besorgt („mehrere Fails"). */
export const WORRY_STREAK = 2
/** Nur die letzten N Ergebnisse zählen (gleitendes Fenster — alte Pannen verblassen). */
export const MOOD_WINDOW = 6

/**
 * Ein AgentEvent → Ergebnis für die Stimmung, oder null wenn es kein Lauf-Ende ist.
 * `done` = Erfolg, `error` = Fehlschlag. `aborted` (User-Stop) und alle Zwischen-Events zählen NICHT.
 */
export function outcomeOf(event: AgentEvent): Outcome | null {
  if (event.kind === 'done') return 'success'
  if (event.kind === 'error') return 'failure'
  return null
}

/**
 * Reine Stimmungs-Ableitung aus der jüngsten Ergebnis-Folge (chronologisch, neuestes ZULETZT):
 * - hinterer Fehler-Streak ≥ WORRY_STREAK → `worried` (mehrere Fails in Folge),
 * - sonst letztes Ergebnis `success` → `happy`,
 * - sonst (leer / einzelner Fehler / gemischt endend ohne Erfolg) → `neutral`.
 * Ein Erfolg bricht den Sorge-Streak (er steht dann am Ende → `happy`).
 */
export function deriveMood(recent: readonly Outcome[]): Mood {
  if (recent.length === 0) return 'neutral'
  let failStreak = 0
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i] === 'failure') failStreak++
    else break
  }
  if (failStreak >= WORRY_STREAK) return 'worried'
  if (recent[recent.length - 1] === 'success') return 'happy'
  return 'neutral'
}

/** Ergebnis anhängen + auf MOOD_WINDOW kappen (für den Hook-State; rein, mutiert nichts). */
export function pushOutcome(recent: readonly Outcome[], o: Outcome): Outcome[] {
  return [...recent, o].slice(-MOOD_WINDOW)
}
