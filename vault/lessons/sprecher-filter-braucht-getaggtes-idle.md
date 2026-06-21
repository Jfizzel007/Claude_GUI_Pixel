---
area: engine
tags: [crosscheck, figuren, events, filter, stop, regress]
---
# Ein Event-Filter hebelt den ungetaggten „Reset"-Event aus → getaggtes Idle nötig

**Kontext:** Cross-Check Stufe 2 — zwei Figuren reagieren nur auf Events ihres Sprechers
(`useCharacterState(speaker)`, Filter `matchesSpeaker`). Reviewer fand: **Stop mitten in einer Runde** ließ
die aktive Figur im letzten Frame hängen.

## Ursache
Der globale „alles-zurücksetzen"-Event beim Stop (`agentStop` → ungetaggtes `{kind:'aborted'}`) hat **keinen
`speaker`**. Eine sprecher-**gefilterte** Figur (`matchesSpeaker(aborted,'a') === false`) bekommt ihn nie. Im
Single-Figur-Modus (kein Filter) fing genau dieses ungetaggte `aborted` den Reset auf — der Filter **hebelt
diesen Auffang aus**. Das rettende `status:'idle'` aus `runQuery` wurde zusätzlich vom `if (session.stopped)
return` des Handlers geschluckt → kein Idle → Figur hängt.

## Regel
**Wer einen Event-Strom filtert (hier nach `speaker`), muss jeden GLOBALEN, ungetaggten Reset-/End-Event**
(aborted/done/idle) prüfen: erreicht er die gefilterten Verbraucher noch? Wenn nicht → **explizit getaggt
nachsenden**. Fix hier: beim Stop im Cross-Check-`finally` für jede Figur ein getaggtes `status:'idle'`.
Allgemein: ein Filter darf das „nie hängen"-Netz (PLAN 5.2) nicht durchlöchern — die kritische **Stop-Sequenz**
mitdenken/prüfen, nicht nur den Happy Path (reine Filter-Tests grün ≠ korrekte Live-Sequenz, vgl.
[[lessons/reducer-rein-aber-event-sequenz-bricht]]).

*Quelle: Cross-Check Stufe 2, Reviewer-FAIL→Fix (2026-06-21). Verknüpft:* [[decisions/zwei-agenten-cross-check]] ·
[[lessons/stop-abort-responsiveness]] · [[index]]
