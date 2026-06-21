---
area: engine
tags: [meilenstein, cross-check, gehirn, retrieval, self-diagnose, index-kappung]
---
# Meilenstein: Der Cross-Check fand einen echten Bug im eigenen Moat (blinde Index-Kappung)

**Was passierte (2026-06-21):** Eine Cross-Check-Debatte zur Frage „größter Hebel über VSCode+CC?" grub —
während sie über das *kompoundierende Gedächtnis* als Moat stritt — einen **realen, code-prüfbaren Fehler im
Retrieval selbst** aus: `composeBrainContext` kappte den Index mit blindem `slice(0, INDEX_MAX_CHARS=12000)`.
`vault/index.md` ist aber **30.535 Zeichen** (2,5× über dem Limit) → ~**60 % der kuratierten Karte fielen still
weg**, positionell (das Letzte zuerst). Niemand (User + Orchestrator) hatte das vorher bemerkt.

**Warum das ein Meilenstein ist (ehrlich eingeordnet):** Nicht „die KI ist schlauer als wir", sondern **das
System hat sich zum ersten Mal selbst diagnostiziert** — die Self-Improving-GUI-These in Aktion. Es war die
*Struktur*, die den Fund erzwang: zwei adversariale Agenten (B muss widerlegen) **mit Repo-Zugriff**, die ihre
Behauptungen **am Code verifizierten**, + der Orchestrator, der den Befund danach **selbst gegenprüfte**.

**Wichtig — Verifikations-Disziplin zahlte sich doppelt aus:** Die Agenten lagen im Detail teils daneben
(`daily/` war NICHT leer = 22 Dateien; „Neuestes fällt zuerst raus" gilt nur fürs globale Anhänge-Gehirn, der
Projekt-Index pflegt Neues teils oben). Erst die **Code-Gegenprüfung** machte den Befund hart. Lehre: einen
Debatten-Befund nie roh übernehmen — am Code messen (`wc -m vault/index.md` → 30535; `brain.ts:10/37`).

**Fix Stufe 1 (umgesetzt, Reviewer FAIL→PASS):** `capIndexToBudget` — **relevanz-/positions-/header-bewusste**
Kappung statt blindem Präfix: Strukturzeilen (Header) bevorzugt behalten (aber budget-geprüft — Reviewer-Fund:
sonst sprengt ein prosa-lastiger Fremd-Index das Limit), Bullets nach **Begriffs-Treffern zur Query** gewichtet
(Chat=Prompt, Cross-Check=Topic; autonome Pfade = Position). So überlebt das *Relevante*, nicht das
Positionell-Erste. Reine Funktion (`queryTerms`/`capIndexToBudget`), getestet.

**Offen (Stufe 2, vorgemerkt):** der eigentliche strukturelle Fix — **Promotions-Loop** (destillierter Kandidat
→ Mensch-Gate → `index.md`+`lessons/` mit **Einfügen-UND-Verdrängen** gegen eine beschränkte Karte) + Abnahme-
test **„promoted ⇒ retrieved"**. Plus Index per `/dream` aktiv unter dem Limit halten (er hinkt 2,5× hinterher).

*Quelle: Cross-Check-Lauf (Frage 2) + Code-Verifikation + Fix Stufe 1, verify 580, Reviewer PASS (2026-06-21).
Verknüpft:* [[decisions/zwei-agenten-cross-check]] · [[lessons/index-first-dashboard-kontext]] ·
[[lessons/diversitaet-vs-denkleistung-debatte]] · [[lessons/adaptive-abschluss-runde-erzwingt-konvergenz]] · [[index]]
