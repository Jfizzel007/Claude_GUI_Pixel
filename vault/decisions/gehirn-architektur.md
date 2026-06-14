---
area: engine
tags: [gehirn, memory, vault, llm-wiki, retrieval, self-steering, architektur]
---

# Decision: Gehirn-Architektur (zweischichtig, selbst-pflegend, retrieval-basiert)

- **Datum:** 2026-06-14
- **Auslöser:** User will den „Gehirn"-Tab vom reinen Vault-Viewer zu einem echten, operativen Gehirn
  ausbauen — Vorbild **llm_wiki** (nashsu), dazu Beispiele **ECC** (affaan-m) + Video „Obsidian + Claude
  Code: zweites Gehirn" (Julian Ivanov). Endziel: Self-Steering-GUI ([[self-steering-gui-endstate]]).

## Recherche-Essenz (3 Quellen)
- **llm_wiki (Hauptvorbild):** Karpathy-Muster *„Mensch kuratiert Quellen, LLM kompiliert/pflegt ein
  persistentes Wiki"*. Drei-Schichten-Immutabilität: **raw/ (read-only) → wiki/ (LLM-generiert) →
  schema.md (Regeln)**. Markdown+YAML-Frontmatter, `[[wikilinks]]`, jede Seite `sources: []`
  (Rückverfolgbarkeit). Seitentypen: entities/ concepts/ sources/ queries/ synthesis/ comparisons/
  + `index.md`/`log.md`/`overview.md`/`purpose.md`. **Mehrphasen-Retrieval:** Token-Suche → (optional)
  Vektor (LanceDB) → **Graph-Expansion (2-Hop, 4-Signal-Relevanz)** → Token-Budget (60% Wiki/20%
  Verlauf/5% Index/15% System) → Kontext mit Zitaten. Graph (sigma.js) + Louvain-Cluster +
  „Graph Insights" (überraschende Verbindungen, Wissenslücken: isolierte Seiten, dünne Cluster,
  Brücken). Bundled **MCP-Server** für Claude Code. Stack: **Tauri+React19+TS+Vite** (≈ unser Stack).
- **ECC:** **Geschichtetes Wissen nach Abruf-Frequenz** — Rules (immer) / Instincts (häufige Muster,
  confidence-scored) / Skills (kuratiert) / Agents (eng). **Continuous Learning:** Muster extrahieren →
  clustern (`/evolve`) → promoten (Projekt→global). SessionStart/End-Hooks persistieren ~8k Zeichen
  Kontext. **Strategische Kompaktierung** an Task-Grenzen, **iteratives Retrieval** (breit→eng) gegen
  Subagent-Kontext-Bloat. Token-Disziplin (sonnet für 80%, früh kompaktieren, <10 MCPs, `/clear`).
- **Video (zweites Gehirn):** PARA-Vault (`00 Kontext/01 Inbox/02 Projekte/03 Bereiche/04 Ressourcen/
  05 Daily Notes/06 Archiv/…`) + `CLAUDE.md` am Root als Onboarding; **Claude pflegt/verlinkt selbst**;
  Graph farbig je Ordner; **Daily Notes** (Session-Zusammenfassung); **„merk-dir"-Gewohnheit** als Motor;
  organisch wachsen (klein starten). „Obsidian = Datenbasis, Claude Code = Ausführungsagent."

## Entscheidung — die Architektur
**Zwei geschichtete Gehirne, ein gemeinsames Format (Markdown+Wikilinks), Zugriff über Retrieval +
Werkzeuge (kein Kontext-Dump).**

1. **Zentrales Selbst-Gehirn (App-Gehirn)** — IMMER (schlank) geladen. Wiki ÜBER die GUI selbst:
   was sie ist, Tabs/Agents/Tools/Capabilities, Konventionen, „wie gehe ich mit X um". Fundament der
   Self-Steering-Phase. Liegt im Repo (mitgesichert), z. B. `app-brain/` (gleiche llm_wiki-Form).
2. **Projekt-Gehirn** — pro geladenem Ordner (cwd, siehe Ordner-Verwaltung): dessen `vault/` +
   `CLAUDE.md`/`PLAN.md`. Greift zusätzlich, wenn ein Projekt ins Dashboard geladen ist.

**Schichtung nach Abruf-Frequenz (Best Practice heute — Kontext-Hygiene schlägt alles):**
- **Immer geladen (klein, ~CLAUDE.md-groß):** Identität + `index.md` + harte Regeln. (ECC-SessionStart-Idee.)
- **Pro Aufgabe geholt (Retrieval):** relevante Seiten via Token-Suche → Wikilink-Graph-Expansion
  (→ später optional Embeddings). **Area-skopiert** (Projekt nutzt das schon bei Lessons!).
- **Token-Budget** wie llm_wiki (Wiki-Anteil gedeckelt) statt „alles reinkippen".

**Selbst-Pflege (macht es compound):** Agent schreibt zurück — Decisions, **Lessons (mit `area:` +
Konfidenz)**, **Daily Notes** (Session-Ende-Zusammenfassung), Wikilinks. „Merk-dir"-Aktion in der GUI.
Staleness/Dedupe via `/dream`. (= ECC Continuous-Learning + Video-Gewohnheit + llm_wiki-Maintenance.)

## Was heute (2026-06-14) die besten Ergebnisse bringt — und warum
1. **Geschichteter, geholter Kontext > Voll-Dump.** Volle Kontextfenster senken die Qualität;
   ein schlanker Identitäts-Kern + gezieltes Retrieval ist messbar besser.
2. **Selbst-gepflegtes Markdown-Wiki + Wikilinks als Fundament** (Karpathy/llm_wiki): menschenlesbar,
   git-versioniert, graph-fähig, kein DB-Lock-in. **Embeddings/Vektor = optionaler Booster, nicht Basis.**
3. **Werkzeug-/MCP-vermittelter Zugriff** (`search_brain`/`read`/`write_lesson`) statt Rohdatei-Dump →
   token-effizient + präzise.
4. **Write-back-Disziplin** (Lessons/Decisions/Daily Notes) ist der Compound-Motor.
5. **Graph + „Insights"** (Lücken/Brücken) machen das Gehirn sicht- und pflegbar (Vorbild-Optik:
   BridgeAgent-Radialgraph + llm_wiki sigma.js).
6. **Konfidenz + Area-Scoping + Staleness-Checks** verhindern Verrottung.

## Passt perfekt, weil
- Unser `vault/` ist **schon llm_wiki-förmig**: `purpose.md`/`schema.md`/`index.md`/`log.md` +
  `decisions/`(9)/`lessons/`(23, area-skopiert)/`sources/`(4)/`concepts/`(2) + Wikilinks → ~60% fertig.
- **Stack-Match:** llm_wiki = React+TS+Vite → Graph (sigma.js/graphology) direkt portierbar in unseren Renderer.
- **GehirnView** rendert+watcht den Vault schon. Agent-Lauf nutzt schon `cwd` (Projekt-`CLAUDE.md` wird
  vom SDK geladen). Es fehlen: Retrieval, Graph, Write-back-Aktionen, das zentrale Selbst-Gehirn.

## Roadmap (gestaffelt — Self-Steering bleibt das Finale)
- **G1 Fundament festziehen:** `schema.md`/`purpose.md` schärfen; Seitentyp **`entities/`** ergänzen
  (Agents/Tabs/Tools als Seiten); `sources: []`-Frontmatter-Konvention; **Daily Notes** einführen
  (`/handover` schreibt eine).
- **G2 Retrieval-Engine (das Kernstück):** `search_brain` (Token-Suche + Wikilink-Graph-Expansion,
  area-gefiltert, Token-Budget) als Main-Funktion/Tool; relevante Seiten in den Agent-Kontext spielen
  statt Voll-Dump. (Embeddings später optional.)
- **G3 GehirnView-Ausbau:** Graph-Ansicht (sigma.js, farbige Cluster, Insights: Lücken/Brücken) +
  **In-Tab-Editieren** + „Merk-dir"-Aktion (schreibt Lesson/Daily Note) + Projekt-/Zentral-Umschalter.
- **G4 Zentrales Selbst-Gehirn:** `app-brain/` (llm_wiki-Form) über die GUI selbst befüllen
  (Identität, Tabs, Agents, Tools, Konventionen) — immer-geladener Kern + Retrieval-Rest.
- **G5 Self-Steering (Finale):** Selbst-Gehirn + Projekt-Gehirn zusammen → die GUI wartet/erweitert sich
  selbst. Erst wenn G1–G4 + alles andere solide. Siehe [[self-steering-gui-endstate]].

## Bewusst (noch) NICHT
- Kein Vektor-DB/Embeddings am Anfang (erst Token+Graph; Embeddings nur, wenn Retrieval messbar schwächelt).
- Kein Voll-Kontext-Dump des Vaults in jede Anfrage.
- Kein Greenfield — wir **evolvieren** den bestehenden Vault.

Verknüpft: [[index]] · [[self-steering-gui-endstate]] · [[concepts/xp-training-loop]] ·
[[decisions/training-xp-konzept]] · [[sources/llm-wiki]] · [[sources/ecc-agent-os]] · [[sources/obsidian-zweites-gehirn-video]]
