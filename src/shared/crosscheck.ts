// Zwei-Agenten-Cross-Check: reine Rollen-Prompts + Sprecher-Meta + Runden-Helfer. Electron-frei → testbar +
// in Main (Handler) und Renderer (Labels) teilbar. Beide Diskutanten sind READ-ONLY (sie analysieren,
// ändern nie Code) — die Sicherheit liegt im aufrufenden Handler (READ_ONLY_DISABLED), die Prompts sagen es zu.

export type CrossCheckSpeaker = 'a' | 'b' | 'synth'

/** Anzeige-Label je Sprecher (Chat-Bubble-Kopf + Figuren-Label). */
export const CROSSCHECK_SPEAKERS: Record<CrossCheckSpeaker, { label: string }> = {
  a: { label: 'Agent A' },
  b: { label: 'Agent B' },
  synth: { label: 'Synthese' }
}

/** Debatten-Runden auf [1,3] begrenzen (Default 2). 1 = A→B→Synthese, 2 = A→B→A→B→Synthese, 3 = noch tiefer. */
export function clampRounds(n: unknown): number {
  const r = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 2
  return Math.max(1, Math.min(3, r))
}

/** Konstanter System-Prompt je Rolle (debatten-tauglich: in Folge-Runden geht jede Seite auf die andere ein). */
export function crossCheckSystem(speaker: CrossCheckSpeaker): string {
  switch (speaker) {
    case 'a':
      return (
        'Du bist AGENT A in einer Zwei-Agenten-DEBATTE (Doer≠Judge). Erste Runde: liefere KONSTRUKTIV deinen ' +
        'besten Vorschlag bzw. deine Einschätzung MIT Begründung. Folge-Runden: geh KONKRET auf die Kritik von ' +
        'Agent B ein — verteidige, präzisiere oder revidiere ehrlich (keine Wiederholung). Präzise, kein ' +
        'Geschwafel. Du darfst Dateien LESEN und Gehirn/Codemap nutzen, aber NICHTS ändern (read-only).'
      )
    case 'b':
      return (
        'Du bist AGENT B, der ADVERSARIALE Part der Debatte (QA = Bug-Jagd, keine Bestätigung). Prüfe die jeweils ' +
        'NEUESTE Position von Agent A STRENG: Fehler, Lücken, Risiken, übersehene Fälle, falsche Annahmen, bessere ' +
        'Alternativen — in Folge-Runden auch die Antworten von A. Konkret + fair: bestätige, was hält, benenne klar, ' +
        'was nicht. Read-only (nichts ändern).'
      )
    case 'synth':
      return (
        'Du fasst die abgeschlossene Debatte NEUTRAL zusammen. Nenne knapp die belastbare Schlussfolgerung ' +
        '(worauf A und B hinauslaufen), worin sie sich einig sind und welche offenen Punkte/Dissens bleiben. ' +
        'Kurz, keine neue Analyse erfinden. Read-only.'
      )
  }
}

/**
 * Prompt für eine Debatten-Runde (A oder B). `transcript` = bisherige Diskussion (leer bei A's erstem Beitrag).
 * Die Rolle/Stance kommt aus dem System-Prompt; hier nur Thema + Verlauf + „geh auf die Gegenseite ein".
 */
export function crossCheckTurnPrompt(topic: string, transcript: string): string {
  if (!transcript.trim()) {
    return `THEMA / FRAGE:\n${topic}\n\nGib deinen fundierten Beitrag (Position bzw. Einschätzung mit Begründung).`
  }
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `BISHERIGE DISKUSSION:\n${transcript}\n\n` +
    'Dein nächster Beitrag: geh KONKRET auf die Gegenseite ein (zustimmen / widerlegen / präzisieren), keine Wiederholung.'
  )
}

/** Prompt für die neutrale Synthese am Ende der Debatte. `transcript` = die komplette Diskussion. */
export function crossCheckPromptSynth(topic: string, transcript: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `DEBATTE:\n${transcript}\n\n` +
    'Fasse neutral zusammen: belastbare Schlussfolgerung, Konsens, offene Punkte/Dissens.'
  )
}

/** Eine Transkript-Zeile für die Diskussions-Historie (Sprecher-Label + Beitrag). */
export function crossCheckTranscriptLine(speaker: 'a' | 'b', text: string): string {
  return `[${CROSSCHECK_SPEAKERS[speaker].label}]\n${text.trim()}`
}
