// Training-Level-Modell (Schritt 6.2) — pure, NaN-frei, testbar.
// Quelle: vault/decisions/training-xp-konzept.md

/** Schwellen für Level 1–5 (Schnitt der letzten WINDOW Läufe muss >= Schwelle sein). */
export const THRESHOLDS = [40, 55, 68, 80, 90] as const

/** Rollendes Fenster: Anzahl der letzten Läufe, die den Level bestimmen. */
export const WINDOW = 5

export interface LevelInfo {
  /** Aktuelles Level 0–5. Erst ab WINDOW Läufen > 0. */
  level: number
  /** Rollender Schnitt der letzten WINDOW Läufe (0 wenn keine Läufe). */
  rollingAvg: number
  /** Gesamtanzahl der Läufe. */
  runs: number
  /**
   * Fortschritt in Richtung des nächsten Levels, Wert in [0,1].
   * Level 5 (Meister) → 1.0.
   */
  progress: number
  /** Schwelle des aktuellen Levels (0 wenn Level 0). */
  currentThreshold: number
  /** Schwelle des nächsten Levels (100 wenn Level 5). */
  nextThreshold: number
}

/** Hilfsfunktion: Wert auf [lo, hi] begrenzen, NaN-sicher. */
function clamp(value: number, lo: number, hi: number): number {
  if (!Number.isFinite(value)) return lo
  return Math.max(lo, Math.min(hi, value))
}

/**
 * Berechnet Level, rollenden Schnitt und Fortschritt für eine Score-Liste.
 * Nie NaN in der Rückgabe — leere Liste → Level 0, rollingAvg 0, progress 0.
 */
export function computeLevel(scores: number[]): LevelInfo {
  const runs = scores.length

  // Letztes WINDOW-Fenster (oder weniger, wenn noch nicht genug Läufe).
  const recent = scores.slice(-WINDOW)

  // Durchschnitt NaN-frei: Division nur wenn Elemente vorhanden.
  const rollingAvg =
    recent.length > 0
      ? recent.reduce((sum, s) => sum + s, 0) / recent.length
      : 0

  // Level erst ab WINDOW Läufen vergeben.
  const level =
    runs >= WINDOW
      ? THRESHOLDS.filter((t) => rollingAvg >= t).length
      : 0

  const currentThreshold = level > 0 ? THRESHOLDS[level - 1] : 0
  const nextThreshold = level < 5 ? THRESHOLDS[level] : 100

  // Fortschritt innerhalb des aktuellen Level-Bands.
  // Nenner ist immer > 0: Minimalband = 40 (L0→L1), Maximalband = 10 (L4→L5=100).
  // Level 5: currentThreshold=90, nextThreshold=100 → (avg-90)/10, clamp → 1.
  const progress =
    level === 5
      ? 1
      : clamp((rollingAvg - currentThreshold) / (nextThreshold - currentThreshold), 0, 1)

  return { level, rollingAvg, runs, progress, currentThreshold, nextThreshold }
}
