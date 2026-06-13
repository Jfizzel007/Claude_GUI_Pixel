import { describe, it, expect } from 'vitest'
import * as os from 'os'
import * as path from 'path'
import { resolveVaultPath } from './vault'

// resolveVaultPath tests — nur Pure-Logik, kein Dateisystem nötig.
describe('resolveVaultPath', () => {
  const root = path.join(os.tmpdir(), 'test-vault')

  it('gibt absoluten Pfad für gültige .md-Datei in der Wurzel zurück', () => {
    const result = resolveVaultPath(root, 'index.md')
    expect(result).toBe(path.join(root, 'index.md'))
  })

  it('gibt absoluten Pfad für gültige .md-Datei in einem Unterordner zurück', () => {
    const result = resolveVaultPath(root, 'lessons/foo.md')
    expect(result).toBe(path.join(root, 'lessons', 'foo.md'))
  })

  it('gibt null bei ../-Ausbruch zurück', () => {
    expect(resolveVaultPath(root, '../outside.md')).toBeNull()
  })

  it('gibt null bei tief verschachteltem ../-Ausbruch zurück', () => {
    expect(resolveVaultPath(root, 'sub/../../outside.md')).toBeNull()
  })

  it('gibt null bei absolutem Pfad zurück', () => {
    expect(resolveVaultPath(root, path.join(os.tmpdir(), 'other.md'))).toBeNull()
  })

  it('gibt null für Nicht-.md-Dateien zurück', () => {
    expect(resolveVaultPath(root, 'index.txt')).toBeNull()
    expect(resolveVaultPath(root, 'secrets.json')).toBeNull()
  })

  it('gibt null für Pfad ohne Endung zurück', () => {
    expect(resolveVaultPath(root, 'index')).toBeNull()
  })
})
