---
area: engine
tags: [decision, gehirn, retrieval, area-sharding, kontext-budget]
---

# Entscheidung: area-Sharding aufgeschoben — Query→Area-Router zuerst (und nur wenn der Sensor es zeigt)

**Kontext (2026-06-24, am Code geprüft):** 98 Lessons liegen flach in `vault/lessons/`; der ganze
Lessons-Index wird pro Anfrage injiziert (gekappt bei `INDEX_MAX_CHARS`=16000). Idee aus den Cross-Checks:
nach `area:` sharden (`lessons/<area>/`) → nur die anfrage-relevante area-Karte injizieren.

**Entscheidung: NICHT jetzt sharden.** Begründung (Prämisse-Check):
1. **`capIndexToBudget` rankt schon nach Query-Relevanz** (`src/main/brain.ts`): bei Überlauf überleben die
   query-relevantesten Bullets + Struktur-Zeilen, der Rest fällt. Das ist eine *feinere* Version dessen, was
   area-Sharding grob (pro Ordner) täte → der Hauptnutzen ist großteils schon da, Über-Cap ist graceful.
2. **Es gibt KEIN Query→Area-Routing.** `area:` wird nur fürs Schreiben/Graph genutzt, nicht im Injektions-
   Pfad. → Dateien zu verschieben ändert allein NICHTS am Injizierten; der Nutzen hängt an einem Baustein,
   der noch fehlt.
3. **Hohe Blast-Radius:** 98 Umzüge + flacher `readdirSync(lessons)` (Brain-Health/Promote) → Rekursion +
   alle `[[lessons/<slug>]]`-Pfad-Links + Index-Split. Großes Risiko.
4. Index ist gerade **unter** dem Cap (15.238 nach `/dream`) → nicht dringend.

**Trigger (wann doch):** der Brain-Health-**Sensor** `injectedChars` ([[brain-health-injizierte-summe]]) zeigt
wiederholt deutlichen Über-Cap-Druck, den `/dream`-Kompaktieren nicht mehr fängt.

**Dann der RICHTIGE erste Schritt — NICHT der FS-Umzug, sondern der Query→Area-Router:** die Anfrage nach
area klassifizieren → nur die relevante(n) area-Sektion(en) des Index injizieren. **Klein + ohne Datei-Umzug**
baubar (Index bleibt flach, nur die Injektion filtert) und **messbar** gegen die heutige Relevanz-Kappung.
Erst wenn der Router *gemessen* schlägt, lohnt der volle FS-Shard (gegated, hart getestet).

Verwandt: [[brain-health-injizierte-summe]] · [[index-first-dashboard-kontext]] · [[decider-map-only-autonomous-audience]] · [[gehirn-architektur]]
