// Sprite-Sheet-Assets beider Companion-Figuren — geteilt von SpriteDebug (eine Figur) und CrossCheckStage
// (zwei Figuren beim Cross-Check). character-1 = Teufel, character-2 = Catgirl (heller Gegenpart). Beide Chibis → scale 2.
import type { SpriteSheetData } from './types'
import c1Sheet from '../assets/character-1.png'
import c1Data from '../assets/character-1.json'
import c2Sheet from '../assets/character-2.png'
import c2Data from '../assets/character-2.json'

export const COMPANION_ASSETS = {
  'character-1': { sheetUrl: c1Sheet, data: c1Data as SpriteSheetData, scale: 2 },
  'character-2': { sheetUrl: c2Sheet, data: c2Data as SpriteSheetData, scale: 2 }
} as const
