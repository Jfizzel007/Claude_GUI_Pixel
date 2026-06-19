import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import { join } from 'path'
import { readSelfsteerRuns, openAutoRunAudit, RUNS_DIR } from './selfsteer-runs-fs'

let root: string
let runsDir: string

function writeSummary(name: string, obj: unknown): void {
  fs.writeFileSync(join(runsDir, name), typeof obj === 'string' ? obj : JSON.stringify(obj))
}

beforeEach(() => {
  root = fs.mkdtempSync(join(os.tmpdir(), 'cgp-runs-'))
  runsDir = join(root, RUNS_DIR)
  fs.mkdirSync(runsDir, { recursive: true })
})
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('readSelfsteerRuns (7.27c)', () => {
  it('fehlender appRoot / fehlender Ordner → leeres Array (kein Crash)', () => {
    expect(readSelfsteerRuns(null)).toEqual([])
    expect(readSelfsteerRuns(join(root, 'gibtsnicht'))).toEqual([])
  })

  it('liest gültige Summaries, neueste zuerst', () => {
    writeSummary('2026-06-18T08-00-00-000Z-aaa.json', {
      when: '2026-06-18T08:00:00.000Z',
      goal: 'alt',
      outcome: 'discarded'
    })
    writeSummary('2026-06-18T09-00-00-000Z-bbb.json', {
      when: '2026-06-18T09:00:00.000Z',
      goal: 'neu',
      outcome: 'awaiting-review',
      completed: 2
    })
    const runs = readSelfsteerRuns(root)
    expect(runs).toHaveLength(2)
    expect(runs[0].goal).toBe('neu') // neueste zuerst
    expect(runs[1].goal).toBe('alt')
  })

  it('überspringt .events.jsonl und kaputte/leere JSONs (kein Crash)', () => {
    writeSummary('2026-06-18T08-00-00-000Z-aaa.json', { when: '2026-06-18T08:00:00.000Z', goal: 'gut' })
    writeSummary('2026-06-18T08-00-00-000Z-aaa.events.jsonl', '{"kind":"step"}\n{"kind":"phase"}\n')
    writeSummary('kaputt.json', '{ das ist kein json')
    writeSummary('leer-goal.json', { when: '2026-06-18T08:00:00.000Z', goal: '' }) // normalize → null
    const runs = readSelfsteerRuns(root)
    expect(runs).toHaveLength(1)
    expect(runs[0].goal).toBe('gut')
  })

  it('kappt auf limit', () => {
    for (let i = 0; i < 5; i++) {
      writeSummary(`2026-06-18T0${i}-00-00-000Z-x.json`, {
        when: `2026-06-18T0${i}:00:00.000Z`,
        goal: `g${i}`
      })
    }
    expect(readSelfsteerRuns(root, 3)).toHaveLength(3)
  })
})

describe('openAutoRunAudit (G5.4)', () => {
  it('schreibt Events-JSONL + Summary, die readSelfsteerRuns wieder liest', () => {
    const audit = openAutoRunAudit(root, '2026-06-20T10-00-00-000Z', 'abc123')
    audit.appendEvent({ kind: 'phase', phase: 'running' })
    audit.appendEvent({ kind: 'step', index: 1, title: 'Test ergänzen' })
    audit.finalize({
      when: '2026-06-20T10:05:00.000Z',
      goal: 'JSDoc ergänzen',
      outcome: 'awaiting-review',
      completed: 1,
      eventsFile: audit.eventsFile
    })
    const runs = readSelfsteerRuns(root)
    expect(runs).toHaveLength(1)
    expect(runs[0].goal).toBe('JSDoc ergänzen')
    expect(runs[0].eventsFile).toBe(audit.eventsFile)
    const lines = fs.readFileSync(join(runsDir, audit.eventsFile), 'utf8').trim().split('\n')
    expect(lines).toHaveLength(2)
    expect(JSON.parse(lines[0]).phase).toBe('running')
  })

  it('appRoot=null → No-op-Schreiber (kein Crash, schreibt nichts)', () => {
    const audit = openAutoRunAudit(null, '2026-06-20T10-00-00-000Z', 'xyz')
    expect(() => {
      audit.appendEvent({ kind: 'phase', phase: 'running' })
      audit.finalize({ when: 'x', goal: 'y', outcome: 'discarded' })
    }).not.toThrow()
    expect(readSelfsteerRuns(root)).toEqual([])
  })

  it('legt den .selfsteer-runs-Ordner bei Bedarf selbst an', () => {
    const fresh = fs.mkdtempSync(join(os.tmpdir(), 'cgp-audit-'))
    try {
      const audit = openAutoRunAudit(fresh, '2026-06-20T11-00-00-000Z', 'def456')
      audit.finalize({ when: '2026-06-20T11:00:00.000Z', goal: 'frisch', outcome: 'discarded' })
      expect(readSelfsteerRuns(fresh)).toHaveLength(1)
    } finally {
      fs.rmSync(fresh, { recursive: true, force: true })
    }
  })
})
