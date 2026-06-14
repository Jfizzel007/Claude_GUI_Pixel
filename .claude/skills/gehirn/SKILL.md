---
name: gehirn
description: Use when recalling or updating this project's knowledge base — the Obsidian "Gehirn" in vault/ (decisions, lessons, entities, concepts, sources, daily notes). Reads vault/index.md first, then greps/opens only the relevant area-scoped pages (Memory-Store pattern — never dump the whole vault), and writes findings back as lessons/decisions/daily notes. Triggers: Gehirn, vault, recall, remember, "merk dir", look up a decision/lesson, was wissen wir über X.
---

# Gehirn — Projekt-Wissen abrufen & pflegen (Memory-Store-Muster)

Der `vault/`-Ordner IST das Gedächtnis (= „Memory Store" aus Anthropics Talk 5: ein Dateisystem, das
du mit `grep`/`read` durchsuchst). Lade **nie** den ganzen Vault in den Kontext — das verschlechtert die
Qualität. Stattdessen: **Index zuerst → gezielt holen.** Grundlage: [[decisions/gehirn-architektur]].

## Struktur (kurz)
- `index.md` — **Einstieg**: Slug + Einzeiler je Seite (lies das zuerst).
- `purpose.md` (Ziel/Scope) · `schema.md` (Seitentypen + Frontmatter-Regeln) · `log.md` (Protokoll).
- `decisions/` · `lessons/` (area-skopiert!) · `entities/` (Bausteine/Agents) · `concepts/` ·
  `sources/` (externe Refs) · `daily/` (Tagesnotizen, von `/handover`).

## ABRUF (Pflicht-Reihenfolge)
1. **`vault/index.md` lesen** — finde die passenden Slugs.
2. **Gezielt suchen** statt wide-grep/Voll-Dump — nutze den Helfer:
   ```
   python .claude/skills/gehirn/scripts/search_brain.py "<suchbegriff>" [--area ui|engine|art|training|infra|general]
   ```
   Er liest `index.md`-Treffer + gruppiert Fundstellen je Seite (area-gefiltert). Alternativ direkt
   `Grep` auf `vault/`.
3. **Nur die 1–3 relevanten Seiten öffnen** (`Read`). Bei Bedarf den Wikilinks `[[…]]` folgen
   (1 Hop). Area zum Task passend wählen — keine fremden Bereiche laden.

## SCHREIBEN (großzügig — `/dream` räumt später auf)
- **Erkenntnis/Fix** → `vault/lessons/<slug>.md` mit Frontmatter `area:` (Pflicht) + `tags:` (= `/lesson`).
- **Entscheidung** → `vault/decisions/<slug>.md` (Kontext · Optionen · Wahl · Begründung · Datum).
- **Baustein/Agent/Feature** → `vault/entities/<slug>.md` (Was · Rolle · Verknüpfungen).
- **Externe Referenz** → `vault/sources/<slug>.md`. **Abgeleitete Seiten:** `sources:`-Frontmatter setzen.
- **Session-Ende** → `vault/daily/YYYY-MM-DD.md` (via `/handover`).
- **Immer:** H1-Titel, kebab-case-Dateiname, Wikilinks zu Verwandtem, **`index.md` aktualisieren**
  (Slug + Einzeiler), bei nennenswerten Sachen `log.md`.

## Aufräumen
`/dream` (alle ~10 Sessions): dedupe, anreichern, Staleness-Check, Index-Neubau — **non-destruktiv**
(erst Plan zeigen). Prinzip: beim Schreiben großzügig, beim Aufräumen systematisch.
