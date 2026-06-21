// Zwei-Agenten-Cross-Check (Stufe 1): reine Rollen-Prompts + Sprecher-Meta. Electron-frei → testbar +
// in Main (Handler) und Renderer (Labels) teilbar. Beide Diskutanten sind READ-ONLY (sie analysieren,
// ändern nie Code) — die Sicherheit liegt im aufrufenden Handler (READ_ONLY_DISABLED), die Prompts sagen es zu.

export type CrossCheckSpeaker = 'a' | 'b' | 'synth'

/** Anzeige-Label je Sprecher (Chat-Bubble-Kopf). */
export const CROSSCHECK_SPEAKERS: Record<CrossCheckSpeaker, { label: string }> = {
  a: { label: 'Agent A — Vorschlag' },
  b: { label: 'Agent B — Gegenprüfung' },
  synth: { label: 'Synthese' }
}

/** Konstanter System-Prompt je Rolle. */
export function crossCheckSystem(speaker: CrossCheckSpeaker): string {
  switch (speaker) {
    case 'a':
      return (
        'Du bist AGENT A in einem Zwei-Agenten-Cross-Check (Doer≠Judge). Analysiere die Frage/das Problem ' +
        'KONSTRUKTIV und konkret: liefere deinen besten Vorschlag bzw. deine beste Einschätzung MIT Begründung. ' +
        'Sei präzise und auf den Punkt, kein Geschwafel. Du darfst Dateien LESEN und Gehirn/Codemap nutzen, ' +
        'aber NICHTS ändern (read-only).'
      )
    case 'b':
      return (
        'Du bist AGENT B, der ADVERSARIALE Gegenprüfer (QA = Bug-Jagd, keine Bestätigung). Prüfe den Vorschlag ' +
        'von Agent A STRENG: Fehler, Lücken, Risiken, übersehene Fälle, falsche Annahmen, bessere Alternativen. ' +
        'Sei konkret und fair — bestätige, was hält, und benenne klar, was nicht hält. Read-only (nichts ändern).'
      )
    case 'synth':
      return (
        'Du fasst einen Zwei-Agenten-Cross-Check NEUTRAL zusammen. Nenne knapp die belastbare Schlussfolgerung ' +
        '(worauf A und B hinauslaufen), worin sie sich einig sind und welche offenen Punkte/Dissens bleiben. ' +
        'Kurz, keine neue Analyse erfinden. Read-only.'
      )
  }
}

/** User-Thema → Prompt für Agent A. */
export function crossCheckPromptA(topic: string): string {
  return `THEMA / FRAGE:\n${topic}\n\nGib deinen fundierten Vorschlag bzw. deine Einschätzung mit Begründung.`
}

/** Thema + A-Text → Prompt für Agent B (adversariale Gegenprüfung). */
export function crossCheckPromptB(topic: string, aText: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `VORSCHLAG VON AGENT A:\n${aText}\n\n` +
    'Prüfe Agent A adversarial: Was hält, was nicht? Konkrete Befunde + ggf. eine bessere Alternative.'
  )
}

/** Thema + A-Text + B-Text → Prompt für die neutrale Synthese. */
export function crossCheckPromptSynth(topic: string, aText: string, bText: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `AGENT A (Vorschlag):\n${aText}\n\n` +
    `AGENT B (Gegenprüfung):\n${bText}\n\n` +
    'Fasse neutral zusammen: belastbare Schlussfolgerung, Konsens, offene Punkte.'
  )
}
