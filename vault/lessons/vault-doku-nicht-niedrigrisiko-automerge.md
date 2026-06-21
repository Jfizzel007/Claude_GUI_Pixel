---
area: engine
tags: [selfsteer, vault, gehirn, automerge, risiko, crosscheck]
---
# Vault/Doku ist NICHT niedrig-risiko fürs Auto-Merge

**Kontext/Auslöser:** Zwei-Agenten-Cross-Check (2026-06-21) zur Frage „alle Self-Steering-Läufe bei grünem
Gate auto-mergen?". Agent A schlug eine „Auto-Apply für Niedrigrisiko-Zonen (`vault/`, Doku, Kommentare)"-Stufe
vor; Agent B widerlegte die Risiko-Einstufung (Befund 2).

## Erkenntnis
**Die intuitive Risiko-Achse „Code = riskant, Doku/Vault = harmlos" ist für dieses Projekt falsch.** Der Vault
ist das **kompoundierende Gedächtnis** (Index-First-Retrieval; `app-brain` wird in Anfragen injiziert). Eine
**falsch auto-gemergte Lesson** ist kein lokaler Tippfehler — sie **propagiert still über die „Karte zuerst"
in jedes künftige Projekt** und verfälscht Entscheidungen, ohne dass ein Gate oder ein einzelnes Projekt sie
fängt. Das ist potenziell **höheres Langzeit-Risiko** als ein Code-Diff (den Gate/Review/das Projekt abfangen).

## Regel
- **Vault-Schreibvorgänge nie auto-mergen.** Bestehender Schutz bleibt: Write-back schreibt **kuratierbare
  Stubs** nach `vault/daily/` (nicht in den Index); `/dream` + Mensch kuratieren.
- Beim Klassifizieren von „Risiko-Zonen" die **Architektur** mitdenken, nicht nur „Code vs. Text": was sich
  still über das Gedächtnis verbreitet, ist hochwirksam.
- Grünes Gate bleibt **Mindest-, nicht hinreichende** Bedingung — auch (gerade) für Doku.

*Quelle: Cross-Check-Lauf, Befund 2. Verknüpft:* [[decisions/zwei-agenten-cross-check]] ·
[[decisions/g5-auto-loop-scheduler]] · [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] · [[index]]
