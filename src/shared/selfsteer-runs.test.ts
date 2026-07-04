import { describe, it, expect } from 'vitest'
import {
  normalizeRunSummary,
  formatRunFacts,
  summarizeRuns,
  failedStepCount,
  runOutcomeMeta,
  buildRunRecapFacts,
  buildAutoSessionRecap,
  formatUsage,
  normalizeUsage,
  buildRunReportMd,
  sortReviewQueue,
  type RunSummary
} from './selfsteer-runs'

function make(over: Partial<RunSummary>): RunSummary {
  return {
    when: '2026-06-18T08:00:00.000Z',
    goal: 'Test-Ziel',
    repo: 'C:\\repo',
    baseBranch: 'main',
    branch: null,
    outcome: 'discarded',
    completed: 0,
    stoppedAt: null,
    reason: null,
    verdict: null,
    gated: null,
    applied: false,
    applyErr: null,
    applyBlocked: null,
    perStep: [],
    eventsFile: 'x.events.jsonl',
    diffStat: '',
    ...over
  }
}

describe('FP.8: formatUsage / normalizeUsage', () => {
  it('formatUsage: Tokens + ~USD; leer/Null/Nuller → ""', () => {
    expect(formatUsage({ inputTokens: 800, outputTokens: 450, costUsd: 0.042 })).toBe('1.3k Tokens · ~$0.0420')
    expect(formatUsage({ inputTokens: 120, outputTokens: 80, costUsd: 0.001 })).toBe('200 Tokens · ~$0.0010')
    expect(formatUsage({ inputTokens: 0, outputTokens: 0, costUsd: 0 })).toBe('')
    expect(formatUsage(undefined)).toBe('')
    expect(formatUsage(null)).toBe('')
  })
  it('normalizeUsage: defensiv, negatives/NaN → 0, alles-Null → undefined', () => {
    expect(normalizeUsage({ inputTokens: 10, outputTokens: 5, costUsd: 0.01 })).toEqual({ inputTokens: 10, outputTokens: 5, costUsd: 0.01 })
    expect(normalizeUsage({ inputTokens: -3, outputTokens: 'x', costUsd: NaN })).toBeUndefined()
    expect(normalizeUsage(null)).toBeUndefined()
    expect(normalizeUsage({ inputTokens: 0, outputTokens: 7, costUsd: 0 })).toEqual({ inputTokens: 0, outputTokens: 7, costUsd: 0 })
  })
})

describe('normalizeRunSummary (7.27c)', () => {
  it('akzeptiert eine vollständige Audit-Summary', () => {
    const raw = make({ outcome: 'awaiting-review', completed: 2, branch: 'self-steer/x', verdict: 'pass', gated: true })
    const n = normalizeRunSummary(raw)
    expect(n).not.toBeNull()
    expect(n?.outcome).toBe('awaiting-review')
    expect(n?.completed).toBe(2)
    expect(n?.verdict).toBe('pass')
  })

  it('lehnt Nicht-Objekte / fehlendes goal|when ab (kaputte Datei → null)', () => {
    expect(normalizeRunSummary(null)).toBeNull()
    expect(normalizeRunSummary('x')).toBeNull()
    expect(normalizeRunSummary({ when: '2026', goal: '' })).toBeNull()
    expect(normalizeRunSummary({ goal: 'g' })).toBeNull() // when fehlt
  })

  it('füllt fehlende Felder defensiv mit Defaults', () => {
    const n = normalizeRunSummary({ when: '2026-06-18T08:00:00Z', goal: 'g' })
    expect(n).not.toBeNull()
    expect(n?.outcome).toBe('discarded') // unbekanntes outcome → discarded
    expect(n?.completed).toBe(0)
    expect(n?.baseBranch).toBe('main')
    expect(n?.perStep).toEqual([])
    expect(n?.applied).toBe(false)
  })

  it('filtert kaputte perStep-Elemente (kein Crash der Sektion)', () => {
    const n = normalizeRunSummary({
      when: 'w',
      goal: 'g',
      outcome: 'awaiting-review',
      completed: 1,
      perStep: [null, 'x', 42, { title: 'echt', outcome: 'passed', verdict: 'pass', attempts: 1 }]
    })
    expect(n?.perStep).toHaveLength(1)
    // failedStepCount/formatRunFacts dürfen danach NICHT crashen
    expect(() => failedStepCount(n!)).not.toThrow()
    expect(() => formatRunFacts(n!)).not.toThrow()
  })

  it('ignoriert unbekanntes outcome/verdict', () => {
    const n = normalizeRunSummary({ when: 'w', goal: 'g', outcome: 'bogus', verdict: 'maybe', completed: -5 })
    expect(n?.outcome).toBe('discarded')
    expect(n?.verdict).toBeNull()
    expect(n?.completed).toBe(0) // negativ → 0
  })

  it('reviewNote: non-empty string bleibt erhalten; leer oder fehlend → undefined', () => {
    const withNote = normalizeRunSummary({ when: '2026-06-18T08:00:00Z', goal: 'g', reviewNote: 'Reviewer: FAIL, Token statt Hex.' })
    expect(withNote?.reviewNote).toBe('Reviewer: FAIL, Token statt Hex.')

    const emptyNote = normalizeRunSummary({ when: '2026-06-18T08:00:00Z', goal: 'g', reviewNote: '' })
    expect(emptyNote?.reviewNote).toBeUndefined()

    const missingNote = normalizeRunSummary({ when: '2026-06-18T08:00:00Z', goal: 'g' })
    expect(missingNote?.reviewNote).toBeUndefined()
  })
})

describe('failedStepCount', () => {
  it('zählt nur gescheiterte Schritte', () => {
    const s = make({
      perStep: [
        { title: 'a', outcome: 'passed', verdict: 'pass', attempts: 1 },
        { title: 'b', outcome: 'failed', attempts: 1 },
        { title: 'c', outcome: 'passed', verdict: 'pass', attempts: 1 }
      ]
    })
    expect(failedStepCount(s)).toBe(1)
  })
})

describe('formatRunFacts (deterministisch)', () => {
  it('applied → gemergt', () => {
    expect(formatRunFacts(make({ outcome: 'applied', applied: true, completed: 3 }))).toBe('3 Schritte gemergt nach main')
  })

  it('awaiting-review → verifiziert + Review-Verdict + Branch liegt', () => {
    const s = make({ outcome: 'awaiting-review', completed: 2, branch: 'self-steer/x', verdict: 'pass' })
    expect(formatRunFacts(s)).toBe('2 Schritte verifiziert · Review PASS · Branch liegt bereit (nicht gemergt)')
  })

  it('awaiting-review zeigt blockierten Auto-Merge', () => {
    const s = make({ outcome: 'awaiting-review', completed: 1, verdict: 'pass', applyBlocked: 'Diff berührt Secrets' })
    expect(formatRunFacts(s)).toContain('Auto-Merge blockiert: Diff berührt Secrets')
  })

  it('discarded → nichts verifiziert (+ Grund)', () => {
    expect(formatRunFacts(make({ outcome: 'discarded', reason: 'Decider: fertig' }))).toBe(
      'nichts verifiziert (Decider: fertig)'
    )
    expect(formatRunFacts(make({ outcome: 'discarded' }))).toBe('nichts verifiziert')
  })

  it('gatefail → Gate rot', () => {
    expect(formatRunFacts(make({ outcome: 'gatefail' }))).toBe('Gate rot — nichts angewandt')
  })

  it('hängt fehlgeschlagene Schritte an', () => {
    const s = make({
      outcome: 'awaiting-review',
      completed: 2,
      verdict: 'pass',
      perStep: [
        { title: 'a', outcome: 'passed', verdict: 'pass', attempts: 1 },
        { title: 'b', outcome: 'failed', attempts: 1 }
      ]
    })
    expect(formatRunFacts(s)).toContain('1 Schritt fehlgeschlagen')
  })

  it('Singular/Plural korrekt', () => {
    expect(formatRunFacts(make({ outcome: 'applied', completed: 1 }))).toBe('1 Schritt gemergt nach main')
  })
})

describe('summarizeRuns (Batch)', () => {
  it('leer → leerer String', () => {
    expect(summarizeRuns([])).toBe('')
  })

  it('zählt Ergebnis/gemergt/ohne/Schritte korrekt', () => {
    const runs = [
      make({ outcome: 'awaiting-review', completed: 3 }),
      make({ outcome: 'applied', completed: 2 }),
      make({ outcome: 'discarded', completed: 0 }),
      make({ outcome: 'gatefail', completed: 0 })
    ]
    expect(summarizeRuns(runs)).toBe('4 Läufe · 2 mit Ergebnis (1 gemergt) · 2 ohne · 5 Schritte verifiziert')
  })

  it('Singular bei einem Lauf', () => {
    expect(summarizeRuns([make({ outcome: 'applied', completed: 1 })])).toBe(
      '1 Lauf · 1 mit Ergebnis (1 gemergt) · 0 ohne · 1 Schritt verifiziert'
    )
  })
})

describe('buildRunRecapFacts (7.27c/2 — LLM-Erdung)', () => {
  it('trivial (nichts verifiziert, keine Schritte) → leer (kein LLM-Call)', () => {
    expect(buildRunRecapFacts(make({ outcome: 'discarded', completed: 0, perStep: [] }))).toBe('')
  })

  it('enthält Ziel, Ausgang, Schritte + Reviewer-Urteil', () => {
    const s = make({
      outcome: 'awaiting-review',
      completed: 1,
      verdict: 'pass',
      perStep: [{ title: 'Token statt Hex', outcome: 'passed', verdict: 'pass', attempts: 1 }],
      diffStat: 'diff --git a/x b/x'
    })
    const txt = buildRunRecapFacts(s)
    expect(txt).toContain('Ziel: Test-Ziel')
    expect(txt).toContain('Verifizierte Schritte: 1')
    expect(txt).toContain('Reviewer-Urteil: PASS')
    expect(txt).toContain('Token statt Hex')
    expect(txt).toContain('Diff (Anfang):')
  })

  it('discarded MIT gescheiterten Schritten ist nicht trivial', () => {
    const s = make({ outcome: 'gatefail', completed: 0, perStep: [{ title: 'x', outcome: 'failed', attempts: 1 }] })
    expect(buildRunRecapFacts(s)).not.toBe('')
  })

  it('nennt blockierten Auto-Merge', () => {
    const s = make({ outcome: 'awaiting-review', completed: 1, applyBlocked: 'Diff berührt Secrets' })
    expect(buildRunRecapFacts(s)).toContain('Auto-Merge blockiert: Diff berührt Secrets')
  })
})

describe('runOutcomeMeta', () => {
  it('liefert Symbol+Label je Outcome', () => {
    expect(runOutcomeMeta('applied').icon).toBe('✓')
    expect(runOutcomeMeta('awaiting-review').icon).toBe('◷')
    expect(runOutcomeMeta('gatefail').icon).toBe('⚠')
    expect(runOutcomeMeta('discarded').icon).toBe('✗')
  })
})

describe('buildAutoSessionRecap (G5)', () => {
  it('leer → ""', () => {
    expect(buildAutoSessionRecap([])).toBe('')
  })
  it('betont 0 gemergt + zählt Branches/Schritte', () => {
    const r = buildAutoSessionRecap([
      { goal: 'a', completed: 3 },
      { goal: 'b', completed: 0 },
      { goal: 'c', completed: 2 }
    ])
    expect(r).toBe('3 Ziele · 2 mit verifizierten Branches · 5 Schritte · 0 gemergt (zum Review)')
  })
  it('Singular bei einem Ziel/Schritt', () => {
    expect(buildAutoSessionRecap([{ goal: 'x', completed: 1 }])).toBe(
      '1 Ziel · 1 mit verifizierten Branches · 1 Schritt · 0 gemergt (zum Review)'
    )
  })
})

describe('buildRunReportMd (Quick-Win: Lauf als Text kopieren)', () => {
  it('formatiert Ziel/Schritte/Reviewer/Diff; leere Abschnitte weg', () => {
    const md = buildRunReportMd({
      goal: 'Test-Ziel',
      outcome: 'discarded',
      perStep: [
        { title: 'Schritt A', outcome: 'passed', verdict: 'pass' },
        { title: 'Schritt B', outcome: 'failed' }
      ],
      reviewNote: 'Reviewer: FAIL, Begruendung.',
      verdict: 'fail',
      diff: 'diff --git a/x b/x'
    })
    expect(md).toContain('**Ziel:** Test-Ziel')
    expect(md).toContain('**Ausgang:** discarded')
    expect(md).toContain('1. [✓] Schritt A (Review: pass)')
    expect(md).toContain('2. [✗] Schritt B')
    expect(md).toContain('### Reviewer (fail)')
    expect(md).toContain('Reviewer: FAIL, Begruendung.')
    expect(md).toContain('```diff')
    expect(md).not.toContain('### Gate') // kein gateOut übergeben
  })

  it('Live-Schritte via steps + stepStatus', () => {
    const md = buildRunReportMd({ goal: 'g', steps: ['eins', 'zwei'], stepStatus: ['passed', 'pending'], gateOut: 'OK' })
    expect(md).toContain('1. [✓] eins')
    expect(md).toContain('2. [·] zwei')
    expect(md).toContain('### Gate')
  })

  it('leerer Lauf → nur Titel', () => {
    expect(buildRunReportMd({})).toBe('## Self-Steering-Lauf')
  })

  it('Builder-Transkript wird aufgenommen (Tool-Aufrufe wie run_probe sichtbar)', () => {
    const md = buildRunReportMd({ goal: 'g', builder: 'run_probe\nProbe: lief durch (exit 0)' })
    expect(md).toContain('### Builder')
    expect(md).toContain('run_probe')
  })
})

describe('sortReviewQueue (Review-Bahn: risikoarm zuerst)', () => {
  const e = (when: string, risk?: { files: number; protected: boolean }): { when: string; risk?: { files: number; protected: boolean } } => ({ when, risk })

  it('Klassen-Reihenfolge: sicher (🟢) → unbekannt (keine Messung) → Schutzpfade (⚠)', () => {
    const sorted = sortReviewQueue([
      e('2026-07-01T10:00:00Z', { files: 3, protected: true }),
      e('2026-07-02T10:00:00Z'), // risk fehlt = git konnte nicht messen
      e('2026-07-03T10:00:00Z', { files: 5, protected: false })
    ])
    expect(sorted.map((x) => (x.risk ? (x.risk.protected ? 'warn' : 'safe') : 'unknown'))).toEqual(['safe', 'unknown', 'warn'])
  })

  it('innerhalb einer Klasse: weniger Dateien zuerst, bei Gleichstand neuere zuerst', () => {
    const sorted = sortReviewQueue([
      e('2026-07-01T10:00:00Z', { files: 9, protected: false }),
      e('2026-07-01T10:00:00Z', { files: 2, protected: false }),
      e('2026-07-02T10:00:00Z', { files: 2, protected: false })
    ])
    expect(sorted.map((x) => `${x.risk?.files}-${x.when.slice(8, 10)}`)).toEqual(['2-02', '2-01', '9-01'])
  })

  it('rein: Eingabe-Array bleibt unangetastet; leere Liste ok', () => {
    const input = [e('2026-07-01T10:00:00Z', { files: 1, protected: true }), e('2026-07-02T10:00:00Z', { files: 1, protected: false })]
    const before = [...input]
    sortReviewQueue(input)
    expect(input).toEqual(before)
    expect(sortReviewQueue([])).toEqual([])
  })
})
