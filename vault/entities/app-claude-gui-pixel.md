---
area: general
tags: [app, identitaet, selbst-gehirn, entity]
---

# Entity: Claude GUI Pixel (die App selbst)

**Was:** Persönliches Claude-Code-Desktop-Cockpit im Pixel-Art-Stil (Electron + React + TypeScript +
Vite, Windows jetzt / CachyOS später). Wrappt Claude Code via `@anthropic-ai/claude-agent-sdk`
(Max-Abo). Siehe [[purpose]].

**Rolle:** Diese Seite ist der **Keim des zentralen Selbst-Gehirns** (Self-Steering-Endziel,
[[self-steering-gui-endstate]]): „Was bin ich, was kann ich, wie bin ich aufgebaut." Wächst organisch.

## Aufbau (Tabs / Sidebar)
- **Dashboard** — Chat mit Claude; Header-Regler: Ordner · Rechte · **Modell · Intelligenz(effort) ·
  Thinking**; ausgewählter **Agent-Badge**; eingebettetes Terminal; Maskottchen (Char-1) reagiert live.
- **Gehirn** — Vault-Viewer (Markdown + Wikilinks + Watcher); wird zum operativen Gehirn ausgebaut
  ([[decisions/gehirn-architektur]]).
- **Agents / Skills** — Katalog (Benutzer- + Projekt-Ebene); Agent-Klick → Dashboard mit Agent aktiv.
- **Ordner** — Projekt-Verwaltung; Klick lädt einen Ordner als `cwd` ins Dashboard.
- **Werkzeuge** — Tool-Schalter. **TODOs / Notizen** — Markdown-Daten. **Training** — XP/Evals.

## Kernsysteme (Entities, wachsen)
- [[entities/aseprite-meister]] · [[entities/pixellab-meister]] (Spezial-Agenten)
- Charakter-Zustandsmaschine + Event-Mapping → [[concepts/agent-event-mapping]]
- Training/XP → [[concepts/xp-training-loop]] · Gehirn → [[decisions/gehirn-architektur]]

## Konventionen (Kurz; voll in CLAUDE.md)
TS `strict` · Renderer ohne Node (Preload-IPC) · Pfade via `path` · Design-Tokens (Dark/Light) ·
Surgical Changes · OS-Weiche nur in `platform.ts` · Commit nach jedem Gate + Push (Backup).

Verknüpft: [[index]] · [[purpose]] · [[self-steering-gui-endstate]]
