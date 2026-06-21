---
area: engine
tags: [crosscheck, debatte, multi-agent, modell-wahl, persona, diversitaet]
---
# Debatten-Diversität: Persona-Linsen schlagen Modell-Mix, solange beide Seiten stark bleiben

**Kontext:** Beim Zwei-Agenten-Cross-Check ([[decisions/zwei-agenten-cross-check]]) war die einzige echte
Schwäche der **geteilte blinde Fleck**: A und B liefen auf demselben Modell und teilten Trainings-/Bias-
Fehlermodi → konnten *gemeinsam* selbstbewusst falsch liegen (im Live-Test tauchte der wichtigste Punkt erst
in der letzten Runde auf). Frage: A und B auf **verschiedene Modelle** (z. B. Opus/Sonnet) oder **beide Opus
mit verschiedenen Personas**?

## Abwägung (der Zielkonflikt)
**Unabhängigkeit vs. Denkleistung.** Verschiedene Modelle haben *unkorreliertere* blinde Flecken (verschiedene
Architekturen irren nicht auf dieselbe Weise) — aber das **schwächere Modell wird zum Flaschenhals**: Es fängt
subtile Fehler des stärkeren nicht und lässt sich in der Debatte leichter „überreden". „Stark + schwach"
verliert dadurch oft gegen „zwei stark, aber verschieden".

## Regel
**Den Großteil der Blindflecken-Reduktion holt man aus verschiedenen DENK-LINSEN (Personas), nicht aus
verschiedenen Modell-Gewichten.** Darum: **beide Diskutanten auf dem stärksten Modell**, dafür **scharf
komplementäre Personas** (hier: A = Pragmatiker/Macher [Lösung/Machbarkeit/Wirkung] ↔ B = Systemdenker/
Skeptiker [Risiko/Langzeit/Grenzfälle/Zweitrundeneffekte]). Die Architektur-Diversität (Modell-Mix) ist ein
*sekundärer* Bonus mit echtem Preis (schwächerer Kritiker) — daher als **Option** anbieten (Modell pro Sprecher
umstellbar) statt als Default erzwingen, und empirisch gegentesten (A/B), nicht aus dem Bauch festlegen.

**Implementierungs-Disziplin:** neutrale Rollen (Synthese, Konvergenz-Schiedsrichter) bleiben auf dem
Default-Modell — nur die *streitenden* Sprecher diversifizieren. Modell-Routing rein additiv halten (Fallback
modelA/B → model → SDK-Default; `pickModel` typ-/leerstring-/injection-sicher); Sicherheit (read-only) bleibt
handler-hartkodiert, vom Modell-Feld unberührt.

Übertragbar auf jeden Multi-Agenten-Aufbau (Judge-Panels, Decider-Varianten): **erst Linsen variieren, Modell
nur wenn beide Seiten stark bleiben.**

*Quelle: Diversität A≠B, verify 573/test:ui 33, Reviewer PASS (2026-06-21); User-Intuition bestätigte den
Forschungsstand. Verknüpft:* [[decisions/zwei-agenten-cross-check]] ·
[[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]] · [[index]]
