---
area: engine
tags: [quelle, anthropic, memory, dreaming, best-practice, gehirn]
---

# Source: Anthropic „Code with Claude" (London) — 6 Applied-AI-Talks

- **Herkunft:** `C:/Users/user/Documents/Projekte/Prompt_Master/knowledge/` (Transkripte + Synthese,
  Stand 2026-06-08/10). Hat bereits unsere `CLAUDE.md` geprägt.
- **Relevanz fürs Gehirn:** v. a. **V5 „Agents that remember"** (Memory Stores + Dreaming) +
  V1 (Agent=Gehirn/Environment=Hände) + V2 (Progressive Disclosure/Skills, Code>Kontext).

## Kern fürs Gehirn (V5)
- **Memory Store = dateisystem-artig**, an Sessions gemountet, Modell hat Read/Write — bewusst Filesystem,
  weil **`bash`/`grep`/Datei-lesen mächtig** sind. Mount-Params `prompt` + `access`. Versioniert.
- **Index-Datei mit Slugs**: Zukunfts-Agent liest den **Index statt wide-grep** über alles.
- **Schreiben großzügig** („write details; dreaming removes later").
- **Dreaming** = async, **multi-agent (1 Subagent/Session), exhaustive**, **non-destruktiv**
  (Output-Store + Diff + Review), tut Fact-Check/Anreichern/Dedupe/Staleness/Index-Neubau. ~95 % Cache.
- **3 Schichten:** Session (ephemer) → Memory Store (verbindet) → Dreaming (pflegt über Zeit).

## ⭐ E1.4 — CMA-Konzept → unsere lokale Entsprechung (bestätigt unser Setup)
| Talk-Konzept | Lokal (dieses Projekt) |
|---|---|
| Memory Store (FS, grep/bash) | **`vault/`** |
| Dreaming (async, non-destruktiv, Index) | **`/dream`** (Plan→anwenden→Index neu) |
| Outcomes (Rubric) | **PLAN-Gates** (prüfbare Kriterien) |
| Callable Agents (Observability) | **`.claude/agents/`** + Rückgabe-Vertrag |
| Session-Events/Logs | **`vault/log.md`** + Git (Commit je Gate) |
| Vaults (Credentials) | `permissions.deny` auf `.env*` |

## Weitere relevante Mechanik (E2/E3)
- **Progressive Disclosure (V2):** System-Prompt nur Immer-Wissen; Situatives in **Skills** (on-demand).
- **Nested `CLAUDE.md` lädt on-demand** + `@imports` (max 4 Ebenen, sparsam) → native Schichtung
  App-/Projekt-Gehirn. Agent-Frontmatter `memory: user|project|local`, `skills:` (vorladen).
- **Code-Ausführung > Daten in den Kontext** (>200k Tokens → drastisch runter).
- Judge: erst Gründe, dann Score. QA = Bug-Hunt. (Schon in CLAUDE.md.)

## Folgerung fürs Gehirn
Bestätigt [[decisions/gehirn-architektur]] vollständig; **schärft G2**: Retrieval = **Memory-Store-Muster**
(`index.md` zuerst lesen → gezielt `grep`/lesen — der Agent kann das via Primitives schon), Embeddings nur
bei Bedarf. `/dream` an V5-Dreaming ausrichten (non-destruktiv, exhaustive, Index-Neubau). Selbst-Gehirn
via schlanke `CLAUDE.md` + Skills (Progressive Disclosure), nicht alles in den System-Prompt.
Verknüpft: [[index]] · [[decisions/gehirn-architektur]] · [[sources/llm-wiki]]
