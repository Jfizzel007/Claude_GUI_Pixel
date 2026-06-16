---
area: general
---

# Eine Leitplanke ist erst eine, wenn getesteter Code sie erzwingt

**Prinzip (projektübergreifend):** „Versprochen ≠ erzwungen." Eine Regel, die nur als Prompt-Text, Doku,
Kommentar oder Konvention existiert, ist **keine** Leitplanke — sie gilt genau so lange, bis jemand (Mensch
oder Agent) sie vergisst. Erst wenn **Code** sie durchsetzt **und ein Test ihre Umgehung scheitern lässt**,
ist sie real.

## Warum
- Audits dieses Projekts fanden das Muster durchgängig: Schutz-Versprechen lagen im Prompt, der reale
  Code-Pfad umging sie (z. B. „deaktiviertes Tool" wurde trotzdem ausgeführt; Secrets-Schutz nur in einem
  von mehreren Apply-Pfaden).
- Prompts/Doku driften; getesteter Code nicht.

## Anwendung
- Jede Sicherheits-/Korrektheits-Regel bekommt einen **reinen, getesteten Helfer** (Tabellen-Tests) + wird an
  der **einen** echten Engstelle erzwungen (Single Source of Truth statt duplizierter Listen).
- Strittige/widersprüchliche Audit-Befunde **am Code verifizieren**, bevor man „fixt" — sonst entsteht
  Cargo-Cult-Code gegen ein Nicht-Problem.
- Zustand/Übergänge als expliziten, getesteten Automaten modellieren (ungültige Übergänge ablehnen), nicht
  ad hoc per Flags.

Verknüpft: [[index]] · [[doer-not-judge]]
