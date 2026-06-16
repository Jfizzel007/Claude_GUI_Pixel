---
area: general
---

# Index zuerst — Karte laden, dann gezielt 1–3 Seiten (nie alles)

**Prinzip (projektübergreifend):** Wissen wird über einen **Index** (Karte) abgerufen, nicht durch Voll-Dump.
Volle Kontextfenster verschlechtern die Qualität — also erst den Index lesen, dann **nur** die 1–3 wirklich
relevanten Seiten öffnen. Memory-Store-Muster.

## Warum
- Großer, irrelevanter Kontext senkt die Antwortqualität und kostet Tokens.
- Ein kuratierter Index (Slug + Einzeiler je Seite) macht das Relevante in O(1) auffindbar.

## Anwendung
- Gehirn/Notizen als `index.md` + Einzelseiten; Abruf: Index → grep/Suche → 1–3 Seiten per Read.
- Den Index **gekappt** anbieten (Bloat-Schutz), Detailseiten on-demand laden.
- Große Recherche in **Subagenten** auslagern (eigener Kontext), nicht im Hauptkontext anhäufen.
- Kontext-Hygiene: zwischen unzusammenhängenden Aufgaben aufräumen statt im verschmutzten Kontext zu kämpfen.

Verknüpft: [[index]]
