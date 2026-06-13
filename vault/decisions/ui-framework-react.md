# Entscheidung: UI-Framework — React (im Renderer)

- **Datum:** 2026-06-13
- **Status:** beschlossen

## Kontext
PLAN-Schritt 0.3 (Electron-Grundgerüst) ließ die Renderer-Technologie offen („electron-vite
o. ä."). Spec/PLAN schreiben kein Framework vor. Die spätere UI ist stark zustands- und
komponentenlastig: streamender Chat-Verlauf, ein-/ausklappbare Tool-Blöcke, viele Sidebar-Tabs,
Sprite-Charaktere mit Zuständen, XP-/Trainings-Ansichten, Dark/Light über Design-Tokens.

## Optionen
1. **React + TypeScript** — größtes Ökosystem, beste Modell-Vertrautheit (schnelle, zuverlässige
   KI-gestützte Iteration), first-class electron-vite-Template. Nachteil: etwas mehr
   Boilerplate/Bundle-Größe.
2. **Svelte** — weniger Boilerplate, kleineres Bundle (gut gegen die Electron-RAM-Sorge), aber
   geringere Modell-Vertrautheit → langsamere/fehleranfälligere KI-Iteration.
3. **Vanilla TS** — minimale Abhängigkeiten, aber Reaktivität/State müsste von Hand gebaut werden
   (widerspricht Simplicity First bei dieser UI-Komplexität).

## Entscheidung
**React 18 + TypeScript** im Renderer (electron-vite-Konventionen, `@vitejs/plugin-react`,
JSX `react-jsx`-Transform).

## Begründung
Die UI-Komplexität rechtfertigt ein reaktives Framework. Unter den Kandidaten gewinnt React durch
Ökosystem + Modell-Vertrautheit → höchste Iterationsgeschwindigkeit für ein KI-gestütztes
Solo-Projekt. Festlegung jetzt ist billig, später teuer (durchzieht alle UI-Schritte).

## Konsequenzen
- Renderer-Stack steht: React 18 + TS strict.
- Bundle-Größe im Blick behalten (Electron-RAM-Sorge aus [[tech-stack-electron]]); bei Bedarf
  Code-Splitting / Lazy-Loading der Tabs.
- Ein späterer Wechsel zu Svelte wäre teuer (UI-Neuschrieb) — daher bewusst früh entschieden.

Verknüpft: [[index]] · [[tech-stack-electron]]
