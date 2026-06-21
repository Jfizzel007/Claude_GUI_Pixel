// Schrift- und Größen-Einstellungen (User-Wunsch): mehrere Schrift-Sets + UI-Größe.
// Mechanik bewusst wie das Theme-Muster (State -> Effect -> localStorage), aber als EIGENE
// Achsen (eigene Effekte/Keys), damit eine reine Schrift-/Größenänderung sicher wirkt.
//
// WARUM Sets statt zweier Font-Wähler: ein kuratierter Wähler setzt --font-ui UND --font-pixel
// zusammen -> garantiert stimmige Kombis, erreicht ALLE Pixel-Flächen (Buttons/Tabs/Labels) und
// sperrt hässliche Misch-Paare strukturell aus. Alle Sets laufen NUR auf gebündelten Fonts
// (offline, OS-identisch) und behalten den vollen Fallback-Stack (fehlende Glyphe != nackter Default).
//
// WARUM Größe = Gesamt-Zoom (CSS zoom), nicht font-size: font-size ist 204x hartkodiert (kein
// Token/rem). Zoom skaliert Text UND Container proportional -> kein Abschneiden in den fix-breiten
// Sidebars/ellipsis-Klemmen, und das Terminal (xterm) skaliert sauber mit (Container- und
// Glyphen-Metrik im selben Koordinatenraum -> Grid bleibt konstant, kein Re-Fit nötig).

export type FontSetId = 'pixel' | 'lesbar' | 'schlicht' | 'soft'

export interface FontSet {
  id: FontSetId
  label: string
  /** Voller --font-ui-Stack (Fallbacks behalten!). */
  ui: string
  /** Voller --font-pixel-Stack. */
  pixel: string
}

// Volle Stacks (nie nur der Schriftname) — sonst fällt eine fehlende Glyphe auf den Browser-Default.
const STACK_PIXELIFY = "'Pixelify Sans', system-ui, sans-serif"
const STACK_PS2P = "'Press Start 2P', monospace"
const STACK_INTER = "'Inter', system-ui, sans-serif"

export const FONT_SETS: FontSet[] = [
  { id: 'pixel', label: 'Pixel (Standard)', ui: STACK_PIXELIFY, pixel: STACK_PS2P },
  { id: 'lesbar', label: 'Lesbar', ui: STACK_INTER, pixel: STACK_PS2P },
  { id: 'schlicht', label: 'Schlicht', ui: STACK_INTER, pixel: STACK_INTER },
  { id: 'soft', label: 'Soft-Pixel', ui: STACK_PIXELIFY, pixel: STACK_PIXELIFY }
]

export type SizeId = 'klein' | 'normal' | 'gross' | 'xl'

export interface SizeOption {
  id: SizeId
  label: string
  /** CSS-zoom-Faktor für die ganze Oberfläche. */
  zoom: number
}

export const SIZES: SizeOption[] = [
  { id: 'klein', label: 'Klein', zoom: 0.9 },
  { id: 'normal', label: 'Normal', zoom: 1 },
  { id: 'gross', label: 'Groß', zoom: 1.1 },
  { id: 'xl', label: 'Sehr groß', zoom: 1.25 }
]

const FONT_KEY = 'cgp-fontset'
const SIZE_KEY = 'cgp-size'

export function loadFontSet(): FontSetId {
  const saved = localStorage.getItem(FONT_KEY)
  return FONT_SETS.some((f) => f.id === saved) ? (saved as FontSetId) : 'pixel'
}

export function loadSize(): SizeId {
  const saved = localStorage.getItem(SIZE_KEY)
  return SIZES.some((s) => s.id === saved) ? (saved as SizeId) : 'normal'
}

/** Schrift-Set auf die CSS-Variablen spiegeln + persistieren. Idempotent (Sync-Aufruf + Effekt). */
export function applyFontSet(id: FontSetId): void {
  const set = FONT_SETS.find((f) => f.id === id) ?? FONT_SETS[0]
  const root = document.documentElement
  root.style.setProperty('--font-ui', set.ui)
  root.style.setProperty('--font-pixel', set.pixel)
  localStorage.setItem(FONT_KEY, set.id)
}

/** UI-Größe als Gesamt-Zoom anwenden + persistieren. setProperty('zoom', ...) ist typ-sicher
 *  (zoom ist nicht in jeder DOM-lib getypt). */
export function applySize(id: SizeId): void {
  const opt = SIZES.find((s) => s.id === id) ?? SIZES[1]
  document.documentElement.style.setProperty('zoom', String(opt.zoom))
  localStorage.setItem(SIZE_KEY, opt.id)
}
