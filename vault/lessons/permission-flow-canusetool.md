---
area: engine
tags: [agent-sdk, permissions, canUseTool, permissionMode, ipc, write-tool, plan-mode, bypass]
---

# Lesson: Umschaltbarer Permission-Schalter — canUseTool, Modus pro Query

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.4 — Modi default/acceptEdits/plan/bypass; Write/Edit scharf geschaltet.
- **Gilt für (Rolle/Bereich):** engine — SDK/Permissions/IPC im Hauptprozess.

## Erkenntnisse / Lösung
- **`canUseTool` funktioniert mit String-Prompt** — in 1.2 aus Vorsicht vermieden, jetzt per
  Recherche (sdk.mjs) + echtem Test widerlegt: Der Callback setzt nur das CLI-Flag
  `--permission-prompt-tool stdio`, unabhängig vom Prompt-Typ. NUR `interrupt()` /
  `setPermissionMode()` / `setModel()` brauchen Streaming-Input. → korrigiert [[tool-events-dontask-nonblocking]].
- **Modus gilt pro `query()`-Aufruf** (kein Laufzeit-Switch bei String-Prompt). Lösung:
  `currentMode`-State im Hauptprozess (`src/main/ipc.ts`); Umschalten wirkt ab der NÄCHSTEN Anfrage;
  UI-Switcher während laufender Antwort `disabled`.
- **`allowedTools` überspringt `canUseTool`** → Lese-Tools (Read/Glob/Grep/WebFetch/WebSearch) lösen
  keinen Prompt aus; Write/Edit stehen in `tools`, aber NICHT in `allowedTools` → gehen durch den
  Flow. Reine, testbare `buildToolOptions(mode)` in `src/main/agent.ts`.
- **`bypassPermissions` braucht `allowDangerouslySkipPermissions: true`** (sdk.d.ts:1720), sonst
  Fehler. UI lässt bypass nur nach Warn-Block zu — reiner UI-Schutz (Backend hat kein extra Gate;
  für lokale Single-User-App akzeptabel).
- **Permission-Flow (`src/main/ipc.ts`):** `canUseTool` → `permission:request` an Renderer → Promise
  wartet → `permission:respond` löst auf (`allow`→`{behavior:'allow',updatedInput}` /
  `deny`→`{behavior:'deny',message}`). **Nicht-Hängen (kritisch):** `settled`-Guard idempotent; bei
  Abbruch feuert ein `abort`-Listener → deny; der Listener wird in `settle` wieder entfernt (kein
  Akkumulieren über viele Tools); das `agentSend`-`finally` ruft `session.abort.abort()` → schließt
  offene Prompts auch im Fehlerpfad (kein Map-Leck). Beides waren Review-Befunde, im Schritt behoben.

## Beobachtungen (kein Bug — wichtig fürs Verständnis)
- **Write-Tool: Read-vor-Überschreiben.** Eine EXISTIERENDE Datei muss erst mit `Read` gelesen
  werden, bevor `Write` überschreibt (Tool-Fehler „File has not been read yet"). Sichtbar als
  Block-Folge `Write(fehlgeschlagen) → Read → Write(ok)`. Das ist der eingebaute Überschreib-Schutz
  und ersetzt einen „überschreiben?"-Dialog. Gleicher Pfad → eine Datei, wechselnder Inhalt.
- **`plan`-Modus in der SDK-App:** führt die User-Aufgabe NICHT aus (korrekt), ruft aber
  `ExitPlanMode` (in unserer Tool-Liste nicht vorhanden → Fehler-Block) und schreibt sein internes
  Plan-File nach `~/.claude/plans/`. Der plan-Modus ist auf den interaktiven „Plan vorlegen →
  genehmigen"-Ablauf ausgelegt; in einer Chat-App ohne diesen Flow nur begrenzt nützlich.
  **Backlog:** `ExitPlanMode` abfangen + Plan im Chat zeigen, oder plan-Modus ausblenden.

## Künftig vermeiden / Regel
- SDK-Fähigkeiten gegen die Quelle (sdk.d.ts/sdk.mjs) prüfen statt aus Vorsicht zu meiden — die
  1.2-canUseTool-Annahme war falsch und hätte fast den falschen Weg zementiert.
- Jeder Permission-Prompt MUSS einen garantierten Abbruch-Pfad zu `deny` haben (Abort-Listener +
  `finally`-abort), sonst hängt das SDK auf eine nie kommende Antwort.

Verknüpft: [[index]] · [[tool-events-dontask-nonblocking]] · [[agent-sdk-integration]] · [[stop-abort-responsiveness]] · [[../concepts/agent-event-mapping]]
