/** Sprite-Typen für den Charakter-Player (5.1). Reines Typen-Modul — kein Runtime-Code. */

export type CharacterState = 'idle' | 'think' | 'read' | 'write' | 'tool' | 'success' | 'failure'

/** Alle gültigen Zustände eines Charakters als geordnetes Array. */
export const CHARACTER_STATES: CharacterState[] = [
  'idle',
  'think',
  'read',
  'write',
  'tool',
  'success',
  'failure',
]

export interface SpriteFrame {
  frame: { x: number; y: number; w: number; h: number }
  duration: number
}

export interface SpriteTag {
  name: string
  from: number
  to: number
  direction?: string
}

export interface SpriteSheetData {
  frames: SpriteFrame[]
  meta: {
    image?: string
    size?: { w: number; h: number }
    frameTags: SpriteTag[]
  }
}
