import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import { join } from 'path'
import { readSelfsteerRuns, RUNS_DIR } from './selfsteer-runs-fs'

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
