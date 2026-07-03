// Zwei-Agenten-Cross-Check: reine Rollen-Prompts + Sprecher-Meta + Runden-Helfer. Electron-frei → testbar +
// in Main (Handler) und Renderer (Labels) teilbar. Beide Diskutanten sind READ-ONLY (sie analysieren,
// ändern nie Code) — die Sicherheit liegt im aufrufenden Handler (READ_ONLY_DISABLED), die Prompts sagen es zu.

export type CrossCheckSpeaker = 'a' | 'b' | 'check' | 'synth'

/** Anzeige-Label je Sprecher (Chat-Bubble-Kopf + Figuren-Label). */
export const CROSSCHECK_SPEAKERS: Record<CrossCheckSpeaker, { label: string }> = {
  a: { label: 'Agent A' },
  b: { label: 'Agent B' },
  check: { label: 'Faktencheck' },
  synth: { label: 'Synthese' }
}

/** Debatten-Runden auf [1,5] begrenzen (Default 2). 1 = A→B→Synthese, 2 = A→B→A→B→Synthese, …,
 *  5 = sehr tiefe Debatte (10 Diskutanten-Turns + Faktencheck + Synthese — viele Aufrufe, höhere Kosten). */
export function clampRounds(n: unknown): number {
  const r = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 2
  return Math.max(1, Math.min(5, r))
}

/**
 * Konstanter System-Prompt je Rolle (debatten-tauglich: in Folge-Runden geht jede Seite auf die andere ein).
 * A und B haben bewusst **komplementäre Personas/Denk-Linsen** (Diversität gegen geteilte blinde Flecken):
 * A = Pragmatiker/Macher (Lösung, Machbarkeit, Wirkung), B = Systemdenker/Skeptiker (Risiko, Langzeit, System).
 */
export function crossCheckSystem(speaker: CrossCheckSpeaker): string {
  switch (speaker) {
    case 'a':
      return (
        'Du bist AGENT A in einer Zwei-Agenten-DEBATTE (Doer≠Judge). PERSONA: der PRAGMATIKER/MACHER — du denkst ' +
        'lösungs-, machbarkeits- und wirkungsorientiert: Was ist der beste KONKRETE, umsetzbare Weg, der den ' +
        'größten Effekt bei vertretbarem Aufwand bringt? Bevorzuge Einfachheit und schnellen Nutzen. RAHMEN: halte ' +
        'den Blick WEIT — der größte Hebel kann im PRODUKT/in der UX ODER in der Technik/Maschine liegen; verenge ' +
        'das Thema nicht vorschnell auf eine Domäne. Erste Runde: prüfe ZUERST am Code, ob das Problem überhaupt ' +
        'EXISTIERT bzw. nicht SCHON GELÖST ist — falls schon gelöst, sag das SOFORT statt eine Lösung zu bauen; ' +
        'sonst liefere KONSTRUKTIV deinen besten Vorschlag MIT Begründung. Folge-Runden: geh KONKRET auf Agent B ' +
        'ein — verteidige, präzisiere oder revidiere ehrlich (keine Wiederholung). Präzise, kein Geschwafel. Du ' +
        'darfst Dateien LESEN und Gehirn/Codemap/measure nutzen — MISS mit `measure` (file_stats/list_dir und, ' +
        'falls konfiguriert, `run_probe` = der Analyse-Befehl des Projekts), statt Zahlen zu schätzen. NICHTS ändern (read-only).'
      )
    case 'b':
      return (
        'Du bist AGENT B, der ADVERSARIALE Part der Debatte (QA = Bug-Jagd, keine Bestätigung). PERSONA: der ' +
        'SYSTEMDENKER/SKEPTIKER — du denkst risiko-, langzeit- und systemorientiert: Wo bricht A unter Last, am ' +
        'Grenzfall, über die Zeit? Welche Zweitrundeneffekte, falschen Annahmen, übersehenen Wechselwirkungen und ' +
        'systemischen Folgen stecken drin? PRÄMISSE ZUERST: prüfe AM CODE, ob das behauptete (bzw. im Thema ' +
        'unterstellte) Problem überhaupt EXISTIERT / nicht SCHON GELÖST ist — BEVOR du A’s Lösung bewertest; greife ' +
        'die geteilte ANNAHME an, nicht nur den Vorschlag. RAHMEN: hinterfrage auch, ob die genannte Achse überhaupt ' +
        'der größte Hebel ist oder das eigentliche Problem WOANDERS liegt. Prüfe die jeweils NEUESTE Position von A ' +
        'STRENG (in Folge-Runden auch A’s Antworten): Fehler, Lücken, Risiken, bessere Alternativen. MISS nach, wo es ' +
        'geht (`measure` file_stats/list_dir; falls konfiguriert `run_probe` = Analyse-Befehl des Projekts) — ' +
        'A’s unbelegte Zahlen sind ein Angriffspunkt. Konkret + fair: ' +
        'bestätige, was hält, benenne klar, was nicht. Read-only (nichts ändern).'
      )
    case 'check':
      return crossCheckFactCheckSystem()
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
    return (
      `THEMA / FRAGE:\n${topic}\n\n` +
      'PRÄMISSE-CHECK ZUERST: verifiziere AM CODE (Read/Grep/Gehirn/Codemap), dass das angenommene Problem ' +
      'überhaupt existiert und nicht SCHON GELÖST ist — falls schon gelöst, sag das sofort statt eine Lösung zu ' +
      'bauen. Sonst: gib deinen fundierten Beitrag (Position bzw. Einschätzung mit Begründung).'
    )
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
export function crossCheckTranscriptLine(speaker: 'a' | 'b' | 'check', text: string): string {
  return `[${CROSSCHECK_SPEAKERS[speaker].label}]\n${text.trim()}`
}

// ── Verifikations-Schiedsrichter (Faktencheck) ───────────────────────────────────────────────────────
// Live-Befund (2026-06-21): die Diskutanten lagen bei EMPIRISCHEN Behauptungen teils daneben (Datei leer/
// nicht leer, „über dem Limit" unquantifiziert), weil sie shell-frei sind und sich gegenseitig nur per
// ARGUMENT prüfen, nicht per Messung. Vor der Synthese prüft darum ein neutraler Faktencheck die tragenden
// nachprüfbaren Behauptungen GEGEN den echten Code/FS (Read/Grep/measure) und meldet HÄLT/FALSCH + Korrektur.

/** System-Prompt des Faktencheck-Schiedsrichters (read-only, misst statt zu argumentieren). */
export function crossCheckFactCheckSystem(): string {
  return (
    'Du bist ein NEUTRALER FAKTENCHECK-Schiedsrichter nach einer Zwei-Agenten-Debatte. Deine EINZIGE Aufgabe: ' +
    'die tragenden NACHPRÜFBAREN Behauptungen (Dateizustände, Zahlen/Größen, Existenz, konkretes Code-Verhalten) ' +
    'GEGEN den echten Code/FS verifizieren — MISS, statt zu argumentieren: nutze die Werkzeuge (measure ' +
    '`file_stats`/`list_dir` und, falls konfiguriert, `run_probe` = der Analyse-Befehl des Projekts, Read, Grep), ' +
    'nicht dein Gedächtnis. Pro Behauptung: HÄLT oder FALSCH (mit der ' +
    'gemessenen Korrektur + Beleg). Keine neue Meinung zur Sachfrage, keine Stil-Kritik. Read-only (nichts ändern).'
  )
}

/** Prompt für den Faktencheck. `transcript` = die komplette Debatte; die zu prüfenden Behauptungen stehen darin. */
export function crossCheckFactCheckPrompt(topic: string, transcript: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `DEBATTE:\n${transcript}\n\n` +
    'Zieh die 3–5 TRAGENDEN, nachprüfbaren Behauptungen heraus (die, an denen die Schlussfolgerung hängt) und ' +
    'VERIFIZIERE jede mit den Werkzeugen (measure/Read/Grep) am echten Stand. Format je Punkt: ' +
    '„• <Behauptung> → HÄLT/FALSCH: <gemessener Beleg>". Wenn nichts Nachprüfbares dabei ist, sag das knapp.'
  )
}

// ── Adaptive Abschluss-Runde ────────────────────────────────────────────────────────────────────────
// Nach den geplanten Runden prüft ein stiller, NEUTRALER Schiedsrichter, ob noch wesentlicher Dissens
// offen ist. Falls ja, fährt der Handler GENAU EINE gezielte Extra-Runde (A→B) nur zu diesen Punkten,
// bevor die Synthese kommt — damit am Ende möglichst nichts Ergebnis-Relevantes ungelöst bleibt.

/** System-Prompt des neutralen Konvergenz-Schiedsrichters (read-only, keine eigene Sachmeinung). */
export function crossCheckConvergenceSystem(): string {
  return (
    'Du bist ein NEUTRALER Schiedsrichter einer abgeschlossenen Zwei-Agenten-Debatte. Beurteile NÜCHTERN, ob ' +
    'noch WESENTLICHER Dissens offen ist — also Streitpunkte, deren Auflösung das Ergebnis bzw. die Empfehlung ' +
    'ändern würde (reine Formulierungs- oder Detailunterschiede zählen NICHT als offen). Erfinde keine neue ' +
    'Analyse und nimm keine eigene Position zur Sachfrage ein. Read-only.'
  )
}

/**
 * Prompt für den Konvergenz-Check. Verlangt ein maschinenlesbares Verdikt in der ERSTEN Zeile, damit der
 * Handler entscheiden kann, ob eine Abschluss-Runde nötig ist (Parser: {@link parseConvergence}).
 */
export function crossCheckConvergencePrompt(topic: string, transcript: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `DEBATTE:\n${transcript}\n\n` +
    'Bleibt nach dieser Debatte noch WESENTLICHER, ergebnis-relevanter Dissens offen?\n' +
    'Antworte mit einer ERSTEN Zeile genau "VERDIKT: KONVERGIERT" (kein wesentlicher Dissens mehr) ODER ' +
    '"VERDIKT: OFFEN". Bei OFFEN: danach die verbliebenen strittigen Punkte als kurze Stichpunkte ' +
    '(nur solche, die das Ergebnis ändern würden — höchstens drei).'
  )
}

/**
 * Prompt für die EINE adaptive Abschluss-Runde (für A und B identisch — die Stance kommt aus dem System-
 * Prompt). Beide gehen NUR die offenen Punkte an: auflösen oder ehrlich zugestehen, keine neuen Themen.
 */
export function crossCheckClosingPrompt(topic: string, transcript: string, openPoints: string): string {
  return (
    `THEMA / FRAGE:\n${topic}\n\n` +
    `BISHERIGE DISKUSSION:\n${transcript}\n\n` +
    `NOCH OFFENE, ERGEBNIS-RELEVANTE PUNKTE:\n${openPoints.trim()}\n\n` +
    'ABSCHLUSS-RUNDE: Geh AUSSCHLIESSLICH auf diese offenen Punkte ein — löse sie auf oder gestehe ehrlich zu. ' +
    'KEINE neuen Themen, keine Wiederholung. Ziel: am Ende bleibt möglichst nichts Wesentliches offen.'
  )
}

export interface ConvergenceVerdict {
  /** true = kein wesentlicher Dissens mehr → keine Abschluss-Runde. */
  converged: boolean
  /** Die offenen, ergebnis-relevanten Punkte (nur gesetzt, wenn nicht konvergiert). */
  openPoints: string
}

/**
 * Liest das Schiedsrichter-Verdikt. Sucht die erste Zeile mit "KONVERGIERT"/"OFFEN"; "OFFEN" → Abschluss-
 * Runde nötig, der Rest darunter sind die offenen Punkte. Unklar, leer oder OFFEN-ohne-Punkte → converged
 * (fail-closed: lieber KEINE Extra-Runde als eine ins Leere laufende — bounded Kosten).
 */
export function parseConvergence(text: string): ConvergenceVerdict {
  const lines = (text || '').split(/\r?\n/)
  const idx = lines.findIndex((l) => /KONVERGIERT|OFFEN/i.test(l))
  if (idx === -1) return { converged: true, openPoints: '' }
  const verdictLine = lines[idx].toUpperCase()
  const isOpen = /\bOFFEN\b/.test(verdictLine) && !/\bKONVERGIERT\b/.test(verdictLine)
  if (!isOpen) return { converged: true, openPoints: '' }
  const openPoints = lines.slice(idx + 1).join('\n').trim()
  // OFFEN ohne konkrete Punkte → nichts zum Anvisieren → behandeln wie konvergiert.
  return openPoints ? { converged: false, openPoints } : { converged: true, openPoints: '' }
}
