---
area: general
---

# Doer ≠ Judge — wer baut, bewertet nicht selbst

**Prinzip (projektübergreifend):** Die Instanz, die etwas produziert (Code, Asset, Plan, Analyse), darf nicht
dieselbe sein, die es abnimmt. Selbstbewertung **inflationiert** systematisch — der Produzent ist auf seine
eigene Lösung geeicht und übersieht ihre Schwächen.

## Warum
- Empirisch in diesem Projekt belegt: ein Selbst-Judge gab **74**, ein unabhängiger Judge **56** für dasselbe
  Asset. Derselbe Effekt bei Reviews allgemein („sieht für mich gut aus").
- Ein **frischer Blick ohne Autor-Kontext** findet Bugs/Regressionen, die der Autor wegrationalisiert.

## Anwendung
- Code: ein **separater, adversarialer Reviewer** prüft den Diff (QA = Bug-Jagd, „nimm an, es gibt Probleme").
  Erst Befunde, dann Verdict. Nie der Autor.
- Trainings/Evals: Doer und Judge = **zwei getrennte Läufe**; fester Rubrik + objektive Metrik gegen Inflation.
- Verdict-Disziplin: Begründung zuerst, Urteil als allerletzte Zeile (autoregressiv: erst denken, dann werten).

Verknüpft: [[index]] · [[leitplanke-als-code]]
