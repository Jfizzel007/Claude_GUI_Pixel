// OS-Weiche — die EINZIGE erlaubte Stelle im Code für direkte OS-Abfragen (process.platform).
// Überall sonst verboten und per Gate 0.4 (grep) erzwungen (siehe CLAUDE.md / spec.md).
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
