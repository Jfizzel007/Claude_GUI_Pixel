# Schema — Seitentypen im Vault

Welche Arten von Notizen es gibt und wie sie aufgebaut sind. Querverlinken mit `[[...]]`.

- **decision** (`decisions/`) — eine Entscheidung. Felder: Kontext · Optionen · Wahl · Begründung · Datum.
- **lesson** (`lessons/`) — eine Erkenntnis. Frontmatter: `area:` (Bereich/Rolle) + `tags:`. Felder: Problem · Ursache · Lösung · Künftig vermeiden · Datum · Gilt-für.
- **entity** (`entities/`) — ein Ding im Projekt (Feature, System, Modul, Charakter …). Felder: Was · Rolle · Verknüpfungen.
- **concept** (`concepts/`) — ein wiederkehrendes Konzept/Pattern. Felder: Definition · Anwendung im Projekt.
- **source** (`sources/`) — externe Referenz (Link, Vergleichsspiel, Bild, Doku). Felder: Quelle · Kernpunkte · Relevanz.
- **daily** (`daily/`) — Tagesnotiz je Session (`YYYY-MM-DD.md`). Frontmatter `area: general`.
  Felder: **Erledigt · Offen · Nächster Schritt · Annahmen/Fragen**. Wird von `/handover` geschrieben;
  ist (zusammen mit `log.md`) die Input-Schicht fürs `/dream`-Aufräumen (Memory→Dreaming-Muster).

Konvention: Dateinamen kebab-case slug. Jede Seite oben mit H1-Titel.

**Frontmatter-Konventionen:**
- `area:` (`ui`/`engine`/`art`/`training`/`infra`/`general`) — Skopierung, s. u. Bei `lesson` Pflicht.
- `tags:` — frei, für Suche.
- **`sources:`** (Liste von `[[wikilinks]]` oder Pfaden) — bei abgeleiteten/generierten Seiten die
  **Herkunft** angeben (Rückverfolgbarkeit, llm_wiki-Muster). Roh-Quellen selbst (`sources/`) brauchen es nicht.

**Abruf (Memory-Store-Muster — wichtig):** Wissen NICHT komplett laden. **`index.md` zuerst** (Slugs +
Einzeiler) → dann gezielt `grep`/öffnen, **area-gefiltert**. Werkzeug: Skill `gehirn`
(`.claude/skills/gehirn/`, `search_brain.py`). „Großzügig schreiben, `/dream` räumt auf."

**Skopierung (wichtig):** Lessons/Regeln werden über `area:`/`tags:` einem **Bereich/einer Rolle**
zugeordnet. Beim Arbeiten zieht der Orchestrator **nur die relevanten** (passend zum aktuellen Task),
nicht den ganzen Ordner. So sieht z. B. der „rendering"-Agent keine „engine"-Lessons.
