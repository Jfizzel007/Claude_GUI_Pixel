---
area: engine
tags: [quelle, llm-wiki, gehirn, vorbild]
---

# Source: llm_wiki (nashsu) — Hauptvorbild fürs Gehirn

- **URL:** https://github.com/nashsu/llm_wiki (+ Skill: `npx skills add https://github.com/nashsu/llm_wiki_skill.git`)
- **Was:** Desktop-App (Tauri+React19+TS+Vite, ≈ unser Stack), die aus kuratierten Quellen ein
  **persistentes, selbst-gepflegtes Wiki** baut — statt RAG-„jedes Mal neu".

## Kernideen (für [[decisions/gehirn-architektur]])
- **Karpathy-Muster:** Mensch kuratiert Quellen, LLM kompiliert + pflegt das Wiki.
- **Drei Schichten:** `raw/` (read-only) → `wiki/` (LLM-generiert) → `schema.md` (Regeln).
- **Struktur:** `purpose.md`, `schema.md`, `raw/sources`+`raw/assets`, `wiki/{index.md, log.md,
  overview.md, entities/, concepts/, sources/, queries/, synthesis/, comparisons/}`. Markdown+YAML,
  `[[wikilinks]]`, jede Seite `sources: []` (Rückverfolgbarkeit). **Keine Tags** — Seitentypen + Graph.
- **Ingest:** 2-Schritt (Analyse → Generierung), SHA256-Cache, crash-sichere Queue, Auto-Wikilinks.
- **Retrieval (Mehrphasen):** Token-Suche → optional Vektor (LanceDB) → **Graph-Expansion 2-Hop /
  4-Signal-Relevanz** (Direktlink ×3, Quellen-Overlap ×4, Adamic-Adar ×1.5, Typ ×1) → Token-Budget
  (60% Wiki/20% Verlauf/5% Index/15% System) → Kontext mit `[1][2]`-Zitaten.
- **Graph:** sigma.js+graphology, Louvain-Cluster, „Graph Insights" (überraschende Verbindungen;
  Lücken: isolierte Seiten degree≤1, dünne Cluster <0.15, Brückenknoten).
- **Integration:** lokale HTTP-API (`127.0.0.1:19828`) + **bundled MCP-Server** für Claude Code.

## Übertrag aufs Projekt
Unser `vault/` ist bereits llm_wiki-förmig → wir evolvieren (Retrieval + Graph + entities/ + Daily Notes),
statt neu zu bauen. Embeddings erst optional. Verknüpft: [[index]] · [[decisions/gehirn-architektur]]
