---
area: engine
tags: [selfsteer, builder, mcp, sicherheit, gate, fp.3]
---
# Dem Agenten Ausführung geben = EIN gegatetes Tool, nicht offenes Shell (FP.3)

**Problem:** Der autonome Builder hatte bewusst kein Bash (`BUILDER_DISABLED`) → er konnte seine Änderung
nie empirisch verifizieren, nur diagnostisch raten; erst das nachgelagerte Loop-Gate sagte ja/nein (späte,
teure Korrektur). Volles Shell wäre die naheliegende, aber gefährliche Lösung.

**Lösung (sicher):** Ein eng gefasstes In-process-MCP `mcp__steer__run_gate` (`src/main/steer-tools.ts`,
Muster wie `gehirn-tools.ts`), das AUSSCHLIESSLICH den projekt-aufgelösten Gate-Befehl im aktuellen Worktree
ausführt (`selfsteer.runGate`). Der Builder kann damit zwischen den Schritten **selbst-verifizieren +
-korrigieren** — ohne je eine offene Shell.

**Warum das sicher ist (am Code erzwungen, nicht im Prompt):**
- **Tool-Schema = `{}`** (keine Parameter) + `worktreeDir`/`customGate` per **Closure fixiert** → das Modell
  kann weder einen anderen Befehl noch einen anderen Ort wählen. Argument-Schmuggel strukturell ausgeschlossen.
- **Bash bleibt gesperrt** (`BUILDER_DISABLED=['Bash']` → `buildToolOptions` entfernt es aus tools+allowedTools,
  modus-unabhängig). Das MCP-Tool ist die EINZIGE neue Fähigkeit.
- **Nur der Builder** bekommt es: `mcpServers` wird **pro `runQuery`** injiziert — Decider/Reviewer/Chat setzen
  es nicht → sie sehen `run_gate` nicht.
- **`customGate` ist menschlich gesetzt** (per-Repo userData-Config), nie vom Agenten beeinflussbar.
- **Worktree-isoliert**, no-merge/`applyChange`/Schutzpfade unberührt (rein additiv).
- **best-effort:** scheitert die MCP-Erstellung, läuft der Loop ohne das Tool weiter (Loop-Gate bleibt das Netz).

**Merksatz:** Ausführungs-Fähigkeit für einen autonomen Agenten am **kontrollierten Kanal** (fixiertes Tool)
geben, nicht als offenes Shell — „enger als Bash, nicht weiter". Verallgemeinert das Custom-Gate-Prinzip
([[decisions/custom-gate-fremd-projekte]]) vom Gate-Schritt auf den Builder.

*Gate: verify grün (510), adversarialer Reviewer VERDICT PASS (Sicherheits-Kernfragen alle belegt).*
