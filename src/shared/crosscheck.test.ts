import { describe, it, expect } from 'vitest'
import {
  CROSSCHECK_SPEAKERS,
  crossCheckSystem,
  crossCheckTurnPrompt,
  crossCheckPromptSynth,
  crossCheckTranscriptLine,
  clampRounds,
  crossCheckConvergenceSystem,
  crossCheckConvergencePrompt,
  crossCheckClosingPrompt,
  parseConvergence,
  crossCheckFactCheckSystem,
  crossCheckFactCheckPrompt
} from './crosscheck'

describe('Zwei-Agenten-Cross-Check: Sprecher + Prompts + Runden', () => {
  it('Sprecher-Labels', () => {
    expect(CROSSCHECK_SPEAKERS.a.label).toContain('Agent A')
    expect(CROSSCHECK_SPEAKERS.b.label).toContain('Agent B')
    expect(CROSSCHECK_SPEAKERS.synth.label).toContain('Synthese')
  })

  it('System-Prompts: A konstruktiv, B adversarial, alle read-only', () => {
    expect(crossCheckSystem('a').toLowerCase()).toContain('konstruktiv')
    expect(crossCheckSystem('b').toLowerCase()).toContain('adversarial')
    for (const s of ['a', 'b', 'synth'] as const) {
      expect(crossCheckSystem(s).toLowerCase()).toContain('read-only')
    }
  })

  it('Komplementäre Personas: A=Pragmatiker/Macher, B=Systemdenker/Skeptiker (Diversität A≠B)', () => {
    const a = crossCheckSystem('a').toLowerCase()
    const b = crossCheckSystem('b').toLowerCase()
    expect(a).toContain('pragmatiker')
    expect(a).toContain('machbarkeit')
    expect(b).toContain('systemdenker')
    expect(b).toContain('risiko')
    // Die Linsen müssen sich unterscheiden — A trägt nicht B's Persona und umgekehrt.
    expect(a).not.toContain('systemdenker')
    expect(b).not.toContain('pragmatiker')
  })

  it('Tuning: Prämisse-Check früh + Rahmen-Diversität (A weit, B greift die Annahme an)', () => {
    const a = crossCheckSystem('a').toLowerCase()
    const b = crossCheckSystem('b').toLowerCase()
    // (1) Prämisse-Check früh: A muss in Runde 1 erst prüfen, ob das Problem schon gelöst ist.
    expect(a).toContain('schon gelöst')
    // (2) B greift die geteilte Annahme/Prämisse an, nicht nur den Vorschlag.
    expect(b).toContain('prämisse')
    expect(b).toContain('annahme')
    expect(b).toContain('schon gelöst')
    // (3) Rahmen-Diversität: A hält den Blick weit (Produkt/UX vs Technik), B hinterfragt den Rahmen/Hebel.
    expect(a).toContain('produkt')
    expect(a).toContain('rahmen')
    expect(b).toContain('rahmen')
    expect(b).toContain('hebel')
    // Persona-Trennung (Diversität A≠B) bleibt erhalten.
    expect(a).not.toContain('systemdenker')
    expect(b).not.toContain('pragmatiker')
  })

  it('crossCheckTurnPrompt: erster Beitrag (leeres Transkript) vs Folge-Beitrag', () => {
    const first = crossCheckTurnPrompt('Soll X passieren?', '')
    expect(first).toContain('Soll X passieren?')
    expect(first).not.toContain('BISHERIGE DISKUSSION')
    // Tuning (1): der erste Beitrag verlangt zuerst eine Prämisse-Verifikation am Code.
    expect(first.toLowerCase()).toContain('schon gelöst')
    expect(first.toUpperCase()).toContain('PRÄMISSE-CHECK')

    const follow = crossCheckTurnPrompt('Soll X passieren?', '[Agent A]\nja, weil …')
    expect(follow).toContain('Soll X passieren?')
    expect(follow).toContain('BISHERIGE DISKUSSION')
    expect(follow).toContain('ja, weil …')
    expect(follow.toLowerCase()).toContain('gegenseite')
  })

  it('crossCheckPromptSynth enthält Thema + komplettes Transkript', () => {
    const p = crossCheckPromptSynth('Soll X passieren?', '[Agent A]\nja\n\n[Agent B]\naber Risiko Y')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('ja')
    expect(p).toContain('aber Risiko Y')
  })

  it('crossCheckTranscriptLine: Label + getrimmter Text', () => {
    expect(crossCheckTranscriptLine('a', '  hallo  ')).toBe('[Agent A]\nhallo')
    expect(crossCheckTranscriptLine('b', 'kritik')).toBe('[Agent B]\nkritik')
  })

  it('clampRounds: Default 2, geklemmt auf [1,5]', () => {
    expect(clampRounds(undefined)).toBe(2)
    expect(clampRounds(NaN)).toBe(2)
    expect(clampRounds('x')).toBe(2)
    expect(clampRounds(0)).toBe(1)
    expect(clampRounds(99)).toBe(5)
    expect(clampRounds(1)).toBe(1)
    expect(clampRounds(2)).toBe(2)
    expect(clampRounds(3)).toBe(3)
    expect(clampRounds(5)).toBe(5)
  })
})

describe('Adaptive Abschluss-Runde: Schiedsrichter + Abschluss-Prompt + Verdikt-Parser', () => {
  it('Konvergenz-System: neutral + read-only', () => {
    const s = crossCheckConvergenceSystem().toLowerCase()
    expect(s).toContain('neutral')
    expect(s).toContain('read-only')
  })

  it('crossCheckConvergencePrompt: Thema + Transkript + maschinenlesbares Verdikt', () => {
    const p = crossCheckConvergencePrompt('Soll X passieren?', '[Agent A]\nja\n\n[Agent B]\nnein, Risiko Y')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('Risiko Y')
    expect(p).toContain('VERDIKT: KONVERGIERT')
    expect(p).toContain('VERDIKT: OFFEN')
  })

  it('crossCheckClosingPrompt: nur offene Punkte, keine neuen Themen', () => {
    const p = crossCheckClosingPrompt('Soll X passieren?', '[Agent A]\nja', '- Punkt P bleibt strittig')
    expect(p).toContain('Soll X passieren?')
    expect(p).toContain('Punkt P bleibt strittig')
    expect(p.toUpperCase()).toContain('AUSSCHLIESSLICH')
    expect(p.toLowerCase()).toContain('keine neuen themen')
  })

  it('parseConvergence: KONVERGIERT → converged, keine offenen Punkte', () => {
    const v = parseConvergence('VERDIKT: KONVERGIERT\nNichts Wesentliches offen.')
    expect(v.converged).toBe(true)
    expect(v.openPoints).toBe('')
  })

  it('parseConvergence: OFFEN mit Punkten → nicht konvergiert, Punkte extrahiert', () => {
    const v = parseConvergence('VERDIKT: OFFEN\n- Punkt 1\n- Punkt 2')
    expect(v.converged).toBe(false)
    expect(v.openPoints).toContain('Punkt 1')
    expect(v.openPoints).toContain('Punkt 2')
  })

  it('parseConvergence: OFFEN ohne konkrete Punkte → fail-closed (converged)', () => {
    const v = parseConvergence('VERDIKT: OFFEN')
    expect(v.converged).toBe(true)
    expect(v.openPoints).toBe('')
  })

  it('parseConvergence: leer/unklar → fail-closed (converged, keine Extra-Runde)', () => {
    expect(parseConvergence('').converged).toBe(true)
    expect(parseConvergence('   ').converged).toBe(true)
    expect(parseConvergence('irgendein Geschwafel ohne Verdikt').converged).toBe(true)
  })

  it('parseConvergence: Verdikt nicht in erster Zeile + gemischte Groß-/Kleinschreibung', () => {
    const v = parseConvergence('Kurz vorab:\nverdikt: offen\n- noch strittig: Z')
    expect(v.converged).toBe(false)
    expect(v.openPoints).toContain('noch strittig: Z')
  })
})

describe('Verifikations-Schiedsrichter (Faktencheck)', () => {
  it('Sprecher „check" hat ein Label', () => {
    expect(CROSSCHECK_SPEAKERS.check.label).toContain('Faktencheck')
  })

  it('Faktencheck-System: neutral, misst statt argumentiert, read-only', () => {
    const s = crossCheckFactCheckSystem().toLowerCase()
    expect(s).toContain('faktencheck')
    expect(s).toContain('measure')
    expect(s).toContain('read-only')
    expect(s).toContain('miss')
  })

  it('Mess-Werkzeug run_probe (Analyse-Befehl des Projekts) ist A, B und dem Faktencheck bekannt', () => {
    expect(crossCheckSystem('a')).toContain('run_probe')
    expect(crossCheckSystem('b')).toContain('run_probe')
    expect(crossCheckFactCheckSystem()).toContain('run_probe')
  })

  it('Faktencheck-Prompt: Thema + Transkript + HÄLT/FALSCH-Format', () => {
    const p = crossCheckFactCheckPrompt('Soll X?', '[Agent A]\nDatei ist leer\n\n[Agent B]\nnein')
    expect(p).toContain('Soll X?')
    expect(p).toContain('Datei ist leer')
    expect(p).toContain('HÄLT/FALSCH')
  })

  it('crossCheckTranscriptLine akzeptiert „check"', () => {
    expect(crossCheckTranscriptLine('check', '  geprüft  ')).toBe('[Faktencheck]\ngeprüft')
  })
})
