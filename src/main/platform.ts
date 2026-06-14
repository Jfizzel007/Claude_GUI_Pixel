// OS-Weiche — die EINZIGE erlaubte Stelle im Code für direkte OS-Abfragen (process.platform).
// Überall sonst verboten und per Gate 0.4 (grep) erzwungen (siehe CLAUDE.md / spec.md).
import * as fs from 'fs'
//
// Aufbau bewusst zweigeteilt:
//   1. Reine Entscheidungsfunktionen (Plattform als Parameter) -> für BEIDE OS-Zweige
//      unit-testbar, ganz ohne process.platform zu mocken.
//   2. Dünne Wrapper, die einmalig process.platform lesen und die reinen Funktionen anwenden.

/**
 * Shell-Wahl pro Plattform. Windows -> PowerShell, alle POSIX-Systeme (Linux, …) -> bash.
 * (Terminal-spezifische Argumente kommen erst mit dem eingebetteten Terminal in Schritt 1.5.)
 */
export function shellForPlatform(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'powershell.exe' : 'bash'
}

/**
 * Wurzel des „ganzen Systems" für die Ordnerwahl (Kern-Feature 1: Projektordner bis C:\ bzw. /).
 * Windows -> C:\  ,  POSIX -> /
 */
export function systemRootForPlatform(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'C:\\' : '/'
}

/** Die aktuelle Plattform — die einzige Lesestelle von process.platform im gesamten Code. */
export const currentPlatform: NodeJS.Platform = process.platform

/** Shell für die aktuelle Plattform (z. B. für node-pty in Schritt 1.5). */
export function getShell(): string {
  return shellForPlatform(currentPlatform)
}

/** System-Wurzel für die aktuelle Plattform (Startpunkt der Ordnerwahl). */
export function getSystemRoot(): string {
  return systemRootForPlatform(currentPlatform)
}

/**
 * G5 (Self-Steering): `node_modules` in einen Git-Worktree teilen, damit das Gate dort ohne
 * `npm install` läuft. Windows → Verzeichnis-**Junction** (kein Admin nötig), POSIX → Symlink.
 * Node bildet `'junction'` plattformgerecht ab (Junction auf Windows, Symlink auf POSIX).
 */
export function linkNodeModules(target: string, link: string): void {
  fs.symlinkSync(target, link, 'junction')
}

/**
 * G5: die node_modules-Junction/Symlink eines Worktrees entfernen — **ohne dem Ziel zu folgen**
 * (sonst löscht ein anschließendes rekursives Löschen das ECHTE node_modules). Windows: `rmdirSync`
 * entfernt nur den Reparse-Point (Junction), POSIX: `unlinkSync` entfernt den Symlink. Kein Link → no-op.
 */
export function unlinkNodeModules(link: string): void {
  try {
    fs.lstatSync(link)
  } catch {
    return
  }
  if (currentPlatform === 'win32') fs.rmdirSync(link)
  else fs.unlinkSync(link)
}
