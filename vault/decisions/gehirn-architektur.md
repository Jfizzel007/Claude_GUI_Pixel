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
**Status 2026-06-14:** G1 ✅ · G2 ✅ · G3 ✅ · G4 ✅ · **G5.1 gebaut** (Self-Steering sichere Basis:
Worktree-Isolation + node_modules-Junction + Gate-Runner + Diff-Ansicht + Freigabe/Verwerfen/Neustart,
Tab „Self-Steering"). Mechanismus verifiziert (Worktree+Junction+Gate; **kritischer Junction-Cleanup-Bug
gefunden+gefixt** → echtes node_modules bleibt intakt). **Live-E2E erfolgreich** (2026-06-14): erster
echter Self-Edit über die GUI lief sauber — Builder editierte `capabilities.md` im Worktree → Gate grün →
korrekter Diff → Verwerfen → `main` makellos + node_modules intakt. UX-Fix: Aktionsleiste als fixe Fußzeile
(war bei normaler Fenstergröße unter dem Rand). **G5.2 gebaut** (2026-06-14, Gate grün + committed/gepusht
`a96a567`): **Reviewer-Agent** (Doer≠Judge) prüft den Diff nach grünem Gate read-only (eigener `runQuery`,
`reviewer`-Agent opus/max, `disabledTools:['Write','Edit']` erzwingt read-only — `loadAgentDefinition`
liest `tools:` nicht; zusätzlich greift erst der committete Branch beim Merge, Review-Edits erreichen `main` nie).
`parseVerdict` liest das LETZTE `VERDICT: PASS|FAIL` (advisory — User entscheidet weiter). **Verlauf** in
`userData/self-steer-history.json` (kein Repo-Dirty), Outcome `applied`/`discarded`/`gatefail` + Urteil.
SelfSteerView: Reviewer-Stream + Verdict-Badge + Verlauf-Liste, Flow `gate→review→diff`. +10 Tests (211 grün).
**Live-E2E erfolgreich** (2026-06-14, echte LLM-Calls, 64s): Builder editierte `capabilities.md` → Gate grün
→ **Reviewer lief read-only** (nur `Read`, nie `Write`/`Edit` — assertiert) → strukturierte Befunde +
`VERDICT: PASS` → `parseVerdict`→`pass` → Discard → `main` makellos + `node_modules/.bin` intakt.
**G5.3 gebaut** (2026-06-14, Gate grün + `d2c0a29` gepusht): **Auto-Anwenden als Opt-in-Schalter**
(`localStorage cgp-selfsteer-autoapply`, Kill-Switch via Ref). Feuert NUR bei Reviewer-`pass` UND ohne
**Schutzpfade** (`touchesProtectedPaths`: selfsteer.ts/ipc.ts/platform.ts/agent.ts/package.json/.env*/
.mcp.json/electron.vite.config/tsconfig* → erzwingen manuelle Freigabe auch bei PASS, damit die Autonomie
ihre Leitplanken nicht selbst ändert). **Defense-in-Depth:** Main erzwingt Verdict+Schutzpfade erneut
(`apply(auto)`), UI kann auto nicht durchdrücken; manuelles Anwenden unverändert. Danach **abbrechbarer
Countdown-Neustart** + Transparenz-Banner + „auto"-Tag im Verlauf. +7 Tests (218 grün). **Schutzrail-E2E**
(echter Builder editiert `platform.ts`) live bestanden: Auto-Anwenden blockiert, `main` makellos.
**🎉 Happy-Path live (2026-06-14, user-getrieben in der echten UI):** Schalter an → Builder editierte
`app-brain/capabilities.md` → Gate grün → Reviewer **PASS** → **automatisch übernommen auf `main` + gepusht**
(`4c34d6e`+Merge `753d5a3`), Diff transparent, Countdown erschien + wurde abgebrochen, Worktree/Branch
sauber aufgeräumt. **Erste echte autonome Selbst-Übernahme** — die GUI hat ihr eigenes Gehirn ohne
manuellen Apply-Klick erweitert. **Bugfix** (`a855c8a`): `app.relaunch()` weißer Screen im electron-vite-Dev
→ Dev lädt Renderer neu, Prod relauncht ([[lessons/selfsteer-restart-dev-weisser-screen]]).
**G5.4 gebaut** (2026-06-14, Gate grün + `dd423fe` gepusht): **Mehrschritt-Loop** — `planner`-Agent
(opus/max, read-only) zerlegt ein ZIEL in ≤5 Schritte (`parsePlan`), die nach **Freigabe** sequentiell auf
EINEM Branch laufen (Builder→Gate→Reviewer je Schritt; `getStepDiff`=`HEAD~1..HEAD` pro Schritt, `getDiff`
kumulativ am Ende). Stopp bei Gate rot / Reviewer≠PASS / keine Änderung / Stop / Cap; `resetHard` hält den
Branch auf **nur verifizierten** Schritten; `completed=0`→auto-discard. **Atomar + manueller Apply** (kein
Auto-Apply im Loop v1). UI: Modus-Umschalter, Plan-Freigabe, Schritt-Tracker, Stop. +5 Tests (223 grün).
**2-Schritt-Loop-E2E** (echt, 60s): `getStepDiff` inkrementell, `getDiff` kumulativ, discard→`main` makellos.
**🎉 Happy-Path Mehrschritt live (2026-06-14, echte UI):** Ziel → Planner (sinnvoll **1 Schritt**, nicht
künstlich gesplittet) → Loop (Builder→Gate grün→Reviewer **PASS**) → manueller Apply → **atomarer `--no-ff`-Merge
auf `main` + gepusht** (`734e7da`+Merge `640ade9`); Verlauf-Eintrag `outcome:applied, verdict:pass, auto:false,
steps:1`; „App neu starten" lud instant (Dev-Reload-Fix). **Erste echte Mehrschritt-Loop-Selbst-Übernahme.**
**G5.5 gebaut** (2026-06-14, Gate grün + `ba39918` gepusht): **autonomer agentischer Loop** — `decider`-Agent
(opus/max, read-only) entscheidet je Iteration den nächsten Schritt ODER `DONE` (`parseNextStep`; leer/unklar
→ done = sicherer Abbruch), kein fester Plan. Loop auf EINEM Branch, **Cap 8 Iterationen**: Decider→Builder→
Gate→Reviewer (`getDiffSince` = Schritt-Netto-Diff über Korrektur-Commits). **Selbstkorrektur** (1×): bei
Gate rot / Reviewer≠PASS bekommt der Builder die Fehlerursache zurück; sonst Schritt verwerfen
(`resetHard` auf lastGoodRef) + Decider entscheidet weiter. Branch = nur verifizierte Schritte;
`completed=0`→auto-discard. **Abschluss immer manuell** (kein Auto-Apply im autonomen Lauf v1). UI:
„Autonom"-Schalter, dynamischer Tracker, Korrektur-Anzeige, Stop. +4 Tests (227 grün). **Agentisch-E2E**
(echt, 65s): iter1 Schritt→Gate grün→Reviewer pass→iter2 `DONE`, kumulativer Diff korrekt, discard→`main` makellos.
**Damit ist die Self-Steering-Leiter G5.1–G5.5 vollständig** (sichere Basis → Reviewer → Auto-Anwenden →
Mehrschritt → autonom). **🎉 Happy-Path autonom live (2026-06-14, echte UI):** Ziel → „Autonom" an →
Decider (1 Schritt) → Gate grün → Reviewer PASS → Decider `DONE` → manueller Apply → atomarer Merge auf
`main` + gepusht (`aa5951c`+Merge `9c5c75b`); App neu starten = instant. **Erste autonome agentische
Selbst-Übernahme.** **UX-Fix** (`774fe69`): `.selfsteer` nutzte als einzige View `height:100%` statt
`flex:1` → Body bekam in der auto-hohen Grid-Zeile keine begrenzte Höhe → keine Scrollbar (Diff/Verlauf
abgeschnitten); jetzt `flex:1` wie `.gehirn`/`.tools` → Body scrollt. **Offen:** optional Auto-Apply im
Loop / >1 Korrektur (nur bei Bedarf).
- **G1 Fundament festziehen:** `schema.md`/`purpose.md` schärfen; Seitentyp **`entities/`** ergänzen
  (Agents/Tabs/Tools als Seiten); `sources: []`-Frontmatter-Konvention; **Daily Notes** einführen
  (`/handover` schreibt eine).
- **G2 Retrieval = Memory-Store-Muster (das Kernstück, einfacher als gedacht):** Der Agent hat über
  `cwd` + Primitives **schon** `grep`/`read` auf den `vault/` (= Memory Store, V5). Strategie:
  **`index.md` zuerst** (Slugs+Einzeiler) → gezielt `grep`/lesen statt wide-grep/Voll-Dump
  (V5 „read the index, not wide-grep"). Schritt: Index als Einstieg zuverlässig nutzen (Skill/Instruktion)
  + optional `search_brain`-Helfer (Token-Suche + Wikilink-Graph, area-gefiltert, Token-Budget).
  Embeddings erst, wenn grep+Graph messbar schwächeln.
- **G3 GehirnView-Ausbau:** Graph-Ansicht (sigma.js, farbige Cluster, Insights: Lücken/Brücken) +
  **In-Tab-Editieren** + „Merk-dir"-Aktion (schreibt Lesson/Daily Note) + Projekt-/Zentral-Umschalter.
- **G4 Zentrales Selbst-Gehirn:** `app-brain/` (llm_wiki-Form) über die GUI selbst befüllen
  (Identität, Tabs, Agents, Tools, Konventionen) — immer-geladener Kern + Retrieval-Rest.
- **G5 Self-Steering (Finale):** Selbst-Gehirn + Projekt-Gehirn zusammen → die GUI wartet/erweitert sich
  selbst. Erst wenn G1–G4 + alles andere solide. Siehe [[self-steering-gui-endstate]].

## Bestätigung + Schärfung durch die Anthropic-CwC-Talks (2026-06-14)
Quelle [[sources/anthropic-cwc-talks]] (hat schon unsere CLAUDE.md geprägt) bestätigt die Architektur
**vollständig** und macht sie konkreter/günstiger:
- **Memory+Dreaming ist lokal schon da** (E1.4-Mapping): `vault/`=Memory Store, `/dream`=Dreaming,
  PLAN-Gates=Outcomes, `.claude/agents/`+Rückgabe-Vertrag=Callable Agents, `log.md`+Git=Session-Logs.
- **G2 wird einfacher:** Memory-Store-Muster (Index→grep→lesen) statt eigener Such-Engine; Embeddings optional.
- **`/dream` an V5-Dreaming ausrichten:** non-destruktiv (Plan/Diff→anwenden), exhaustive (pro Area/Session
  ein Subagent), Dedupe/Anreichern/Staleness/**Index-Neubau**. Schreiben großzügig, Aufräumen via dream.
- **Selbst-Gehirn via Progressive Disclosure:** schlanke `CLAUDE.md` (App-Identität, immer) + **Skills**
  (situatives App-Wissen, on-demand) + Vault (Rest, geholt) — nicht alles in den System-Prompt. Native
  Mechanik: nested `CLAUDE.md` (on-demand) + `@imports` + Agent-Frontmatter `memory:`/`skills:`.

## Bewusst (noch) NICHT
- Kein Vektor-DB/Embeddings am Anfang (erst Token+Graph; Embeddings nur, wenn Retrieval messbar schwächelt).
- Kein Voll-Kontext-Dump des Vaults in jede Anfrage.
- Kein Greenfield — wir **evolvieren** den bestehenden Vault.

Verknüpft: [[index]] · [[self-steering-gui-endstate]] · [[concepts/xp-training-loop]] ·
[[decisions/training-xp-konzept]] · [[sources/llm-wiki]] · [[sources/ecc-agent-os]] · [[sources/obsidian-zweites-gehirn-video]]
