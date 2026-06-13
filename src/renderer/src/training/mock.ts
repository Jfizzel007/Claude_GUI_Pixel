// Mock-Daten für den Training-Tab (Schritt 6.2).
// Echte Daten kommen in 6.3 (Trainings-Loop v1).

export interface TrainingSpecialist {
  /** Eindeutiger Schlüssel (slug). */
  name: string
  /** Angezeigter Domänen-Label. */
  domain: string
  /** Score-Verlauf (Werte ∈ [0,100], chronologisch). */
  scores: number[]
  /**
   * Gehirn-Inhalt als Markdown-String.
   * Leer wenn der Agent noch nicht trainiert wurde.
   */
  brain: string
}

export const MOCK_SPECIALISTS: TrainingSpecialist[] = [
  {
    name: 'aseprite-kuenstler',
    domain: 'Pixel-Art / Aseprite',
    // 9 Läufe, steigend — Schnitt der letzten 5: (62+70+74+78+80)/5 = 72.8 → L3
    scores: [35, 42, 52, 60, 62, 70, 74, 78, 80],
    brain: `## Heuristiken des Aseprite-Künstlers

- **Farbpalette zuerst:** Stets mit einer begrenzten Palette (≤16 Farben) starten, Farben bei Bedarf ergänzen — nie im Nachhinein reduzieren.
- **Pixel-Grid beachten:** Konturen in ganzen Pixeln zeichnen; Sub-Pixel-Kanten verwischen die Lesbarkeit bei kleinen Sprites.
- **Kontrast vor Detail:** Ein lesbares Silhouette-Bild (Schwarz auf Weiß) ist Pflicht, bevor Schattierungen hinzukommen.
- **Animationsplanung früh:** Frame-Anzahl und Keyframes festlegen, bevor einzelne Pixel gesetzt werden — vermeidet Nachkorrekturen über alle Frames.
`,
  },
  {
    name: 'code-helfer',
    domain: 'Code',
    // 6 Läufe — Schnitt der letzten 5: (42+48+50+53+55)/5 = 49.6 → L1
    scores: [38, 42, 48, 50, 53, 55],
    brain: `## Heuristiken des Code-Helfers

- **Kleinste Änderung zuerst:** Immer nur den minimalen Diff produzieren, der das Gate erfüllt — keine unbeteiligten Refactorings.
- **Gate-Befehl kennen:** Vor dem ersten Commit prüfen, welcher Befehl als Gate gilt (\`npm run verify\`), und diesen selbst ausführen.
`,
  },
  {
    name: 'neuer-agent',
    domain: '—',
    // Kein Training: Level 0, NaN-frei (Probe).
    scores: [],
    brain: '',
  },
]
