import { describe, it, expect } from 'vitest'
import { shellForPlatform, systemRootForPlatform } from './platform'

// Beide OS-Zweige werden direkt geprüft — ohne die OS-Erkennung zu mocken, weil die
// Entscheidungslogik rein ist (Plattform als Parameter).
describe('platform: Shell-Wahl', () => {
  it('wählt PowerShell auf Windows', () => {
    expect(shellForPlatform('win32')).toBe('powershell.exe')
  })

  it('wählt bash auf Linux', () => {
    expect(shellForPlatform('linux')).toBe('bash')
  })
})

describe('platform: System-Root', () => {
  it('ist C:\\ auf Windows', () => {
    expect(systemRootForPlatform('win32')).toBe('C:\\')
  })

  it('ist / auf Linux', () => {
    expect(systemRootForPlatform('linux')).toBe('/')
  })
})
