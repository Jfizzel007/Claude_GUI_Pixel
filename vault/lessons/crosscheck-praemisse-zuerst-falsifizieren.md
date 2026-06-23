---
area: engine
tags: [cross-check, debatte, prompts, prämisse, diversität, blinder-fleck]
---

# Cross-Check-Tuning: Prämisse zuerst falsifizieren + Frame-Diversität

**Beobachteter Schwachpunkt (live):** In einer echten Debatte bauten **beide** Agenten mehrere Runden
auf einer **falschen geteilten Prämisse** auf („Feature X fehlt / Problem existiert"), die erst der
**End-Faktencheck** widerlegte (X war längst gebaut — `deriveGateSteps` hängt `gate:eval` schon an).
Die Personas waren beide „verbessere die Sache"-orientiert — niemand hatte den Auftrag, **zuerst zu
prüfen, ob das Problem überhaupt real ist**. Folge: Runden Feinschliff an einem Nicht-Problem.

**Fix (rein prompt-seitig, `shared/crosscheck.ts`, drei Hebel):**
1. **Prämisse-Check FRÜH (statt nur am Ende):** Der Eröffnungsbeitrag (Agent A, leeres Transkript) muss
   ZUERST am Code verifizieren, ob das Problem existiert / nicht schon gelöst ist — sonst sofort sagen
   statt eine Lösung zu bauen. Doppelt verankert (A-System-Prompt + erster Turn-Prompt).
2. **B greift die Prämisse an, nicht nur den Vorschlag:** „PRÄMISSE ZUERST: prüfe AM CODE … BEVOR du A's
   Lösung bewertest; greife die geteilte ANNAHME an." So wird die Annahme schon in Runde 1 zweimal
   falsifiziert (A + B), nicht erst vom End-Faktencheck.
3. **Frame-Diversität, nicht nur Temperament:** A hält den Blick WEIT (größter Hebel kann im Produkt/UX
   ODER in der Technik liegen — nicht vorschnell verengen); B hinterfragt den RAHMEN selbst (ist die
   genannte Achse überhaupt der größte Hebel, oder liegt das Problem woanders?). Bisher unterschieden
   sich A/B nur im Stil (Macher vs. Skeptiker), nicht im Blickwinkel → beide landeten in derselben Domäne.

**Prinzip:** Eine Debatte ist nur so gut wie ihre Prämisse. **Falsifiziere die geteilte Annahme früh
und am Code**, sonst optimieren beide Seiten geschlossen ein Nicht-Problem. Drei Falsifikations-Schichten
(A-Eröffnung → B-Angriff → End-Faktencheck) statt einer. Sicherheit bleibt Code-erzwungen
(`READ_ONLY_DISABLED`); die Prompts lenken nur Verhalten ([[leitplanke-als-code-nicht-prompt]] nicht verletzt).
Diversität A≠B (Persona-Trennung) bleibt durch Tests abgesichert.

Gate: verify **634**, test:ui **37**. Reviewer PASS. **Validierung offen:** dieselbe Frage in einem
frischen Chat erneut stellen und das Ergebnis gegen den alten Lauf vergleichen (A/B-Test des Tunings).
Verwandt: [[faktencheck-schiedsrichter-misst-statt-argumentiert]] · [[diversitaet-vs-denkleistung-debatte]] · [[adaptive-abschluss-runde-erzwingt-konvergenz]] · [[cross-check-fand-eigenen-moat-bug]]
