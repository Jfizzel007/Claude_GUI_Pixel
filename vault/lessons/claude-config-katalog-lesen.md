---
area: engine
tags: [claude-config, agents, skills, frontmatter, fs, vitest, cross-platform, dedup, ipc]
---

# Lesson: `~/.claude` + Projekt-`.claude` lesen (Agents/Skills) — Layout, Dedup, testbarer Parser

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 3.2 — Agents-/Skills-Ansicht.
- **Gilt für (Rolle/Bereich):** engine — Main-Prozess liest Claude-Config vom Dateisystem
  (wiederkehrt in M4 „Gehirn"/Vault und M6 Training auf User-Ebene).

## Layout (verifiziert)
- **Agents:** `<root>/.claude/agents/*.md`, YAML-Frontmatter `name`/`description` (+ `model`/`effort`/`tools`).
- **Skills:** `<root>/.claude/skills/<name>/SKILL.md` (ein Unterordner = ein Skill), Frontmatter
  `name`/`description` (+ evtl. `argument-hint`/`allowed-tools`/`user-invocable`).
- `<root>` zweifach: **Benutzer** = `app.getPath('home')`, **Projekt** = `getCurrentCwd()` (das in der
  App gewählte Arbeitsverzeichnis).

## Fallen & Lösungen
- **Dedup-Falle (wichtig):** Default-`cwd` = Home → Projekt-`.claude` == User-`.claude` → ohne Dedup
  würde alles **doppelt** gelistet. Lösung: `path.resolve(projektPfad) === path.resolve(userPfad)` →
  Projekt-Teil überspringen. (Windows-Case-Sensitivity: bei identischer Quelle `app.getPath('home')`
  unkritisch; bei manueller Ordnerwahl theoretisch case-sensitiv — bisher kein Problem, ggf. später
  `toLowerCase` auf Win.)
- **Testbarkeit:** Das FS-Parser-Modul (`src/main/catalog.ts`) **electron-frei** halten — nur `fs`/`path`,
  Pfade als **Parameter** (`listAgents(homeDir, projectDir)`), NICHT `app`/`electron` importieren →
  in vitest ohne Electron ladbar. Electron-Spezifika (home/cwd) erst im IPC-Handler (`ipc.ts`)
  reinreichen. Gleiches „rein halten"-Muster wie `buildToolOptions`/`mapSdkMessage`.
- **Robustheit (Gate „leerer Ordner → leer, kein Crash"):** jeden `readdirSync`/`statSync`/`readFileSync`
  in try/catch → fehlender Ordner / kaputte Datei / fehlende `SKILL.md` = überspringen, nie werfen.
- **Frontmatter minimal parsen (kein YAML-Dep):** Zeilen mit `/\r?\n/` splitten (**CRLF!** echte Dateien
  haben oft `\r\n` — sonst schleppt `description` ein `\r` mit), am **ersten** `:` trennen (Beschreibungen
  enthalten Doppelpunkte, z. B. URLs), umschließende `"`/`'` strippen, erstes Vorkommen gewinnt.
- **Agents vs. Skills sauber trennen:** Agents = `.md`-**Dateien** (`stat.isFile()`), Skills =
  **Unterordner** (`stat.isDirectory()`) mit vorhandener `SKILL.md`. So fällt ein Ordner `x.md` bzw.
  eine lose Datei in `skills/` korrekt raus.

## Künftig vermeiden / Regel
- Claude-Config immer aus **Benutzer- UND Projekt-Ebene** lesen und bei Pfad-Gleichheit **dedupen**.
- Main-Prozess-FS-Logik in ein **electron-freies, parametrisiertes** Modul auslagern → unit-testbar
  (reiner Kern getrennt vom IPC-/Electron-Rand).

Verknüpft: [[index]] · [[tool-gating-via-tools-not-canusetool]] · [[agent-sdk-integration]]
