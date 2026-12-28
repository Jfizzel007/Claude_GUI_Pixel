# Verbesserungen — Claude GUI Pixel

> **Stand:** 2026-06-15 · **Quellen dieses Dokuments:**
> 1. **Voll-Audit** (8 Subagenten, 6 Code-Bereiche + Synthese/Prognose) — Teil 1 & 3
> 2. **Gehirn-Audit** (2 Analysten + Synthese, alle Befunde gegen die Quelle verifiziert) — Teil 2
> 3. **Wissensarchiv** `Prompt_Master/knowledge` (6 Anthropic-„Code with Claude"-Workshops + 3 GitHub-Repos:
>    ECC, Karpathy-Skills, llm_wiki + verifizierte Claude-Code-Mechanik) — Teil 4 (frische Ideen)
>
> Reifegrad-Noten: Architektur **B+** · Self-Steering **B-** · Training **C+** · Tools/MCP **B-/C+** · UI/UX **C+/B-** · Build/Infra **B-/C+** · Gehirn **Mittel**.

---

## ✅ Erledigt-Status (Stand 2026-06-17)
> Abgehakt = im Code verifiziert (Commit/Run referenziert). Offene Punkte bleiben unten in der Analyse.

- [x] **`touchesProtectedPaths` bei Apply + `.env*`/`.mcp.json` hart blocken** — Auto- & manueller Apply gated; 7.25b auch der Headless-`--apply`-Pfad. [[lessons/leitplanke-als-code-nicht-prompt]] · [[lessons/headless-apply-zweite-engstelle]]
- [x] **Bash für Reviewer/Decider/Planner/Judge gesperrt + eine Quelle** — `READ_ONLY_DISABLED`/`BUILDER_DISABLED` (jetzt in `selfsteer-agentic.ts`), `tools:`-Frontmatter wirkt.
- [x] **`current = session` vor `try`** — Busy-Verklemmung beseitigt (`ipc.ts`).
- [x] **PixelLab/MCP ans `disabledTools`-Gating gekoppelt** — `canUseTool` prüft vor Auto-Allow (`ipc.ts:251/434`).
- [x] **Minimale CI (windows + ubuntu) + `engines.node`-Pin** — `.github/workflows/ci.yml`.
- [x] **`applyChange` gegen Merge-Konflikt härten + Pre-Merge-SHA** — 7.16 (`selfsteer.ts`).
- [x] **Loop-Logik aus `ipc.ts` in reine/getestete Funktionen** — 7.25b `runAgenticLoop` + `brain-fs` (electron-frei, headless-fähig).
- [x] **Globaler `:focus-visible`-Fokusstil** — bereits in `App.css` vorhanden.
- [x] **`prefers-reduced-motion` respektieren** — Self-Steering-Lauf 2026-06-17 (App.css).
- [x] **Fehlende Farb-Tokens + `#fff`/Diff → Tokens** — Self-Steering-Läufe 2026-06-17: `App.css` jetzt **0 hartkodierte Farben** (`--text-dim`, `--on-accent`, `--shadow-strong`, `var(--c-*)`).
- [x] **ToolsView-Platzhaltertexte raus** — Self-Steering-Lauf 2026-06-17.
- [x] **Reviewer-FAIL-Grund persistieren + anzeigen** — `reviewNote` an `perStep`/`RunSummary`/`SelfSteerHistoryEntry`; `normalizeRunSummary` whitelistet es; ausklappbarer Block in Verlauf + Nachtläufen (`data-verify`); Round-Trip-Tests; Self-Steering-Läufe 2026-06-20 (`7fcefcc`+`8156dda`, verify 540 / test:ui 26). [[lessons/selfsteer-reviewer-grund-nicht-persistiert]]
- [x] **Self-Steering-Lauf als Text kopieren + einklappbare Sektionen** — `buildRunReportMd` + 📋-Button (Live + Verlauf/Nachtläufe), `<details>`-Sektionen (Builder/Gate/Reviewer/Diff); 2026-06-20 (`4ceb6e9`+`fe69b69`).
- [x] **Builder-Exec Stufe 1 (`run_probe`)** — gegateter read-only Probe-Befehl für den Builder (Selbst-Verifikation des neuen Verhaltens; Gate prüft nur Bestehendes); `createSteerMcp` auch im inline-Loop; rein informativ, Bash gesperrt, Reviewer PASS; 2026-06-21 (`d7c132b`→`01e2dae`, verify 552 / test:ui 29). [[lessons/builder-exec-stufe1-run-probe]]

### ✅ Cross-Check-verifiziert erledigt (Stand 2026-06-22, am Code gemessen)
> Eine Cross-Check-Debatte hat den Backlog (15.6.) am echten `src/` gegengeprüft — diese Punkte sind GEBAUT,
> nicht nochmal anfassen (sonst baut man Gelöstes nach):
- [x] **CSP gesetzt** — `applyContentSecurityPolicy()` in `src/main/index.ts`.
- [x] **`usage.usd`/Token durchgereicht + angezeigt** — `SessionUsage`/`costUsd` end-to-end (`mapSdkMessage`→`addUsage`), `formatUsage` im Chat. (costUsd = Verbrauchs-Indikator, keine echte Rechnung — Max-Abo.)
- [x] **Chat NICHT blockiert während Training/Self-Steering** — Slot-Split 7.29a (`chatJob`/`bgJob` getrennt, Send prüft nur `chatJob`). Die alte „Chat tot"-Annahme (Audit 1.4.2) ist überholt.
- [x] **MCP-Gating wirkt** (`canUseTool` prüft `disabledTools` vor Auto-Allow) · **Bash als opt-in, permission-gateter Schalter** (default aus).
- [x] **Visuelle Selbst-Verifikation** (Screenshot + Vision-Reviewer, Slices 1–4) — `ui-shot.mjs`/`ui-preview.mjs`/`ui-vision-review.mjs` + Review-Queue.
- [x] **Auto-Friction (error-only)** — Push aus dem `error`-Event statt manuellem Pull (s. u.). [[lessons/auto-friction-error-only-push]]

### ✅ Cross-Check-Hebel umgesetzt (Stand 2026-06-23, je mit Gate + adversarialem Reviewer)
> Eine zweite Cross-Check-Debatte (am Code, voll konvergiert) nannte vier Hebel — alle gebaut, nicht nochmal anfassen:
- [x] **Runtime-Jank** — codemap/gitwork raus aus synchronem `spawnSync` → async `execFile` (maxBuffer behalten), STOP killt das git-Kind (nur find_symbol, Query-Signal), Supersede-Guard im Renderer. `c70a0ea`, verify 644. [[lessons/runtime-jank-async-execfile]]
- [x] **Self-Edit-Affordance** — `classifyRestartImpact(diff)` beim Apply: `src/main/**`/Build → „⚠ Neustart nötig" vs. renderer-only → „Ctrl+R reicht"; Restart-Count eigenes Mission-Ledger-Feld, NIE in `ledger.done`. `f595e81`, verify 644. [[lessons/self-edit-affordance-restart-vs-reload]]
- [x] **Permission-Gate** — schreibend/extern (gehirn:merke_global, pixellab=Geld) hinter den Write/Edit-Prompt; read-only (codemap/measure) bleibt auto; pure `classifyInProcessTool`. `0fa69d2`, verify 649. [[lessons/permission-gate-schreibend-extern-prompten]]
- [x] **Factory-vitest** — hermetischer Test der createXMcp-Bau-Naht (dyn. SDK-import+zod), Tool-IDs gegen `*_TOOL_IDS`. `fa67631`, verify 653. [[lessons/factory-naht-hermetischer-test]]
- [x] **Selbst-Karte entstalt** — `app-brain/architecture.md`+`capabilities.md` auf Stand 2026-06-23. `ddedef4`.

**Noch offen (Quick-Wins):** SpriteDebug hinter DEV-Flag · Score-Fallback-50 abschaffen + objektive `0.6·objektiv + 0.4·Judge`-Metrik · PixelLab-Key rotieren + auf env · **PixelLab im Chat ausbauen** (real nur 3 Tools generate/rotate/animate → inpaint + Export; einzige verifiziert offene Fähigkeitslücke) · ✅ **Review-Bahn beschleunigt** (2026-07-04, `06b502d`): Ein-Klick-Approve auf der Queue-Zeile + Risiko-Badge (🟢/⚠ aus git diff base...branch) + pure Vorsortierung risikoarm-zuerst; Batch BEWUSST weggelassen (Sprint-E-Entscheid: jeder Merge einzeln+menschlich; harte Leitplanken unverändert in applyRun) → [[lessons/vault-doku-nicht-niedrigrisiko-automerge]].

### 🔭 Cross-Check 2026-06-23 — Self-Steering-Autonomie härten (NEU, noch NICHT gebaut)
> Dritte Cross-Check-Debatte (A↔B, voll konvergiert + Faktencheck, alle Code-Belege am Stand verifiziert). **Kern­befund:** Die Tool-/Kontext-Asymmetrie ist verkehrt herum — der **risikoreichste** Self-Steering-Agent (Decider, entscheidet *welche Arbeit passiert*; ein Fehlschritt verbrennt einen ganzen Build+Gate+Review-Zyklus) ist der **blindeste** (nur `core.md`, `selfsteer-agentic.ts:163`), während der Chat-Agent (niedriges Risiko) gehirn+codemap+measure+pixellab hat. Priorisiert (Impact/Aufwand):

1. **Decider projekt-bewusst — map-only per Code erzwungen** *(hoch/niedrig)* [✅ KERN ERLEDIGT 2026-06-23, verify 660, Reviewer PASS — [[lessons/decider-map-only-autonomous-audience]]; OFFEN: A/B-Eval-Schiene (Tail messen) + Frontier-First-Query].* Dem Decider `composeBrainContext` (Karte: Slugs+Hooks) statt nur `core.md` geben. **Ship-Fork entschieden: (ii) map-only, NICHT Body-Reads erlauben.** Konkret: neuer Parameter `audience: 'chat' | 'autonomous'` an `composeBrainContext` (durchgereicht über `brain-fs.ts:163`), der für `autonomous` **beide** Read-Einladungen unterdrückt — den root-gegateten `rootHint` (`brain.ts:117-119`) UND die hartkodierte „nur die 1–3 relevanten Seiten öffnen (Read)"-Prosa (`brain.ts:121-124`) — und das Framing auf „diese Lessons existieren; hier nicht auflösen; schwaches Orientierungs-Signal" dreht. **Warum (ii):** der Decider HAT Read/Grep/Glob (`READ_ONLY_DISABLED=['Write','Edit','Bash']`), und ein amputierter Imperativ ohne Body-Caveat ist für eine unbeaufsichtigte, auto-anwendende Rolle gefährlicher als der Body → load-bearing-Caveats gehören in `core.md`/`leitplanke-als-code`, nicht in einen evtl. gezogenen Lesson-Body. Query=`goal` (heute reicht das: Index 16.071 ≈ Cap 16.000 → Ranking bewegt ~1 Bullet; Frontier-First `goal+last-N done` erst hinter Trigger `truncatedChars>0 ∧ später Schritt`). **Absicherung:** (a) reiner Leitplanken-Test (`audience:'autonomous'` ⇒ String enthält weder rootHint noch „öffnen (Read)") + (b) **neue** A/B-Eval-Vergleichsschiene (nicht `gate:eval` wiederverwenden), die die Body-Read-**Tail-Häufigkeit misst statt annimmt**. *Ehrliche Grenze: (ii) entzieht Einladung+Wegweiser, nicht die Erreichbarkeit — der Decider könnte sich per `Glob→Read` doch zum Body hangeln; Tail messen, ggf. cwd sandboxen / Grep+Glob für die Decider-Rolle strippen.*
2. **Visuelle Verifikation in den Loop** *(hoch/mittel-hoch).* End-of-run, **advisory** (Reviewer-Auge), gefüttert vom **automatischen Parent-Commit-Diff** (Worktree branched von HEAD → per-run-Baseline, nie golden → keine Baseline-Wartungsfalle). **Vorbedingung:** rAF/Maskottchen in `ui-shot.mjs` deterministisch machen (reduce-motion / festes Frame) — sonst rauscht der dashboard-Shot (Boot-Tab mit Sprite-Animation, kein Freeze) das Signal tot. Kein hartes pass/fail-Gate (Pixel-Art ändert sich absichtlich).
3. **codemap/measure → Decider** *(mittel/niedrig).* Von der falschen Rolle umhängen: **codemap→Builder gestrichen** (git grep ist blind für die noch *untracked* Builder-Dateien, da `commitWorktree` erst NACH dem Builder läuft → eingebautes Grep/Read ist dort stärker). codemap/measure helfen dem **Decider** (committete Basis, nicht blind) — aber erst, wenn die A/B-Schiene aus #1 zeigt, dass Code-Unkenntnis überhaupt der Engpass ist.
4. **recall-Tool (Gehirn-LESE-Hälfte)** *(✅ ERLEDIGT 2026-07-04, `5b90dc9`)* — `mcp__gehirn__recall`: deterministisches Scoring über globale Lessons + Projekt-vault, Top-3 mit Fundstellen, read-only/auto-allow (getrennt vom gegateten merke_global), CHAT-ONLY wie gefordert (Loop bleibt draußen). Nachtrag in [[lessons/merke-global-mcp-schreibtool]].

**Bonus-Beobachtung (kein Hebel, Dev-Hygiene):** `ipc.ts` ist ein Monolith (~2809 Z., 86 IPC-Handler, 23 `*Sync`); inkrementell in Domänen-Module schneiden (eine Extraktion/Commit) — macht Entwicklung schneller, NICHT die Runtime; ehrlich nicht als „Performance" verkaufen. Plus: `selfsteer.ts` eigenes synchrones `git()` (~40 Aufrufer) kann die UI im Auto-Loop stottern — erst nach gemessenem Symptom angehen.

### 🖥️ Cross-Check 2026-06-23 (Lauf 2) — Chat-Fläche / UI-Ergonomie (NEU, noch NICHT gebaut)
> Vierte Cross-Check-Debatte (A↔B, voll konvergiert + Faktencheck; alle Code-Stellen heute am `src/renderer/src/` verifiziert — auch von mir gegengeprüft). Fokus: frische GUI-Funde jenseits des Audits. **Es ist eine Sammlung, kein Einzel-Sieger.** Priorisiert:

1. **Auto-Scroll-Guard** *(hoch/niedrig)* [✅ ERLEDIGT 2026-06-23, verify 659, test:ui 40, Reviewer PASS — [[lessons/auto-scroll-guard]]].* [ChatView.tsx:301](src/renderer/src/ChatView.tsx#L301) `el.scrollTop = el.scrollHeight` feuert unkonditioniert bei jedem Token → wer hochscrollt, wird zurückgerissen. **Fix nicht naiv** (`scrollHeight−scrollTop−clientHeight<40` im Effect misst post-render ≈ angehängte Höhe → kippt bei Mehrzeilen-Bursts): `onScroll`-Handler führt `atBottomRef` (misst Position VOR dem Render), Effect liest die Ref. Logik als reine `shouldStickToBottom(state)` (Idiom: `transcript.ts`/`diffmodel.ts`) + **eine Playwright-Scroll-Assertion** (der reine Predicate-Test fängt den Timing-Bug allein NICHT).
2. **rAF-koaleszierter Scroll-Write** *(hoch/niedrig)* [✅ ERLEDIGT 2026-07-04, `659cb99` + StrictMode-Fix — max 1 Flush/Frame; **Reviewer fing Blocker**: Unmount-Cleanup ohne Ref-Reset → Guard klemmt nach Doppel-Mount, Dev-Auto-Scroll tot (Prod ok, test:ui prod-maskiert) → Einzeiler-Fix + Lesson-Nachtrag [[lessons/raf-loop-stale-closure-react]]].* Selbst nach #1 läuft auf dem „am Boden folgen"-Normalpfad `scrollTop=scrollHeight` pro Token = erzwungener Layout-Flush; bei Token-Rate > Framerate → N Flushes/Frame (Layout-Thrashing). Scroll-Write per `requestAnimationFrame` koaleszieren (max. 1 Flush/Frame). [[lessons/raf-loop-stale-closure-react]].
3. **Per-Token-Reparse killen (Memo statt Windowing)** *(hoch/mittel).* [:971](src/renderer/src/ChatView.tsx#L971) `md.render(item.text)` steht **inline** in `items.map` ([:959](src/renderer/src/ChatView.tsx#L959)), [:259](src/renderer/src/ChatView.tsx#L259) `setItems(appendText…)` feuert pro Token, **null `React.memo`/`useCallback`** in ChatView → jeder Token re-parst die GANZE Historie als Markdown (O(Historie)/Token). Treiber ist **Parsing, nicht Knotenzahl** → Fix ist **Memo-Row + `md.render`-Cache (LRU/keyed-by-id, sonst wächst die Map unbegrenzt)**, NICHT Virtualisierung. **Bedingung:** Handler (`handleMsgLinkClick` [:972](src/renderer/src/ChatView.tsx#L972) u. a.) via `useCallback` stabilisieren, sonst bailt Memo am ersten Render (No-op).
4. **Ein-Klick-Copy** *(hoch/niedrig).* `navigator.clipboard.writeText` existiert nur in `SelfSteerView` — in ChatView/ToolBlock null. Knopf an **Code-Block + Tool-Ergebnis** (nicht jede Nachricht; Prosa deckt Selektion+Ctrl+C). Muster trägt trivial (kein IPC-Bridge).
5. **Tab-Registry `{ id: Component }`** *(mittel)* [✅ ERLEDIGT 2026-06-23, verify 659, test:ui 45, Reviewer PASS — [[lessons/tab-registry-keep-alive]]].* `App.tsx` hatte zwei pflegepflichtige Routing-Quellen (Positiv-Dispatch :89–105 + 10-gliedrige Negationskette :106) plus `TABS` in `Sidebar.tsx` → eine Registry eint alle drei. Zweitnutzen am selben Ort: **Keep-alive pro Tab** — heute ist nur ChatView keep-alive (`hidden=`), alle anderen unmounten beim Wechsel → lokaler Zustand weg **und** Mount-Effects (Graph laden, Ordner scannen, SelfSteer pollen) feuern jeden Wechsel neu (Re-Mount-IPC). Plus Tastatur-Nav (Ctrl+1..9) fast gratis.
6. **Fehler-Retry** *(mittel/niedrig, off-happy-path)* [✅ ERLEDIGT 2026-06-23, verify 659, test:ui 42, Reviewer PASS — [[lessons/fehler-retry-erneut-senden]]].* [:286](src/renderer/src/ChatView.tsx#L286) schrieb `[Fehler: …]` als totes Item; reißt der Stream bei langer Anfrage → Turn weg, neu tippen. Letzten Prompt resenden anbieten.
7. **Windowing/Virtualisierung** — nur **Notiz, measure-first**: kollabiert nach #3 weitgehend; bewusst keine Item-Schwelle behauptet.

**Querschnitt (wichtig für die Reihenfolge):** #3, #4, #6 teilen sich **Prop-Stabilität** — ohne `useCallback`-stabile Handler ist Memo wertlos und jeder neue Inline-Handler (Copy/Retry) bricht es erneut → als EIN Arbeitsblock „stabile Props + Memo + Copy + Retry" designen, nicht als unabhängige Commits.

### 🎨 Cross-Check 2026-06-23 (Lauf 3) — Render-Pfad + Syntax-Highlighting (NEU; präzisiert Lauf-2-#3/#7)
> Fünfte Cross-Check-Debatte (voll konvergiert + Faktencheck, alle 5 tragenden Behauptungen am Code bestätigt; ich habe :967 + ToolBlock-Body zusätzlich selbst geprüft). Ist die **autoritative, präzise Bau-Spec** für Lauf-2-#3 (Memo) — ersetzt dort „md-Cache LRU"/„Windowing". **Zweistufig, Reihenfolge bindend:**

**Schritt 1 — Render-Pfad-Bug fixen [✅ ERLEDIGT 2026-06-23, verify 653, Reviewer PASS — [[lessons/chatview-render-pfad-memo]]].** Heute: `input` ist lokaler State ([ChatView.tsx:93](src/renderer/src/ChatView.tsx#L93)) → **jeder Tastendruck** re-rendert ChatView, `items.map` ([:959](src/renderer/src/ChatView.tsx#L959)) läuft komplett, `md.render(item.text)` ([:971](src/renderer/src/ChatView.tsx#L971)) re-parst **jede fertige Nachricht** neu, **plus** `ToolBlock` re-synthetisiert `toolInputDiff` im Body ([ToolBlock.tsx:81](src/renderer/src/ToolBlock.tsx#L81)) — Kosten wachsen mit Session-Länge (trifft den Daily-Driver-Kern). Fix, **rein additiv** (Reducer-Referenzstabilität in `transcript.ts` + `key={item.id}` sind verifiziert vorhanden, KEIN Reducer-Umbau):
  - `React.memo(ToolBlock)` — nur `item`-Prop, null-Risiko (verifiziert).
  - Assistant-Nachricht in `React.memo`-Kind `AssistantMessage` + `useMemo(() => md.render(item.text), [item.text])`.
  - **`handleMsgLinkClick` IN die Komponente ziehen** ([:578](src/renderer/src/ChatView.tsx#L578), zustandslos verifiziert) — sonst bricht der per-Render-neue `onClick` ([:972](src/renderer/src/ChatView.tsx#L972)) die memo-Grenze (No-op). Das ist die „Hinge wandert Daten→Props"-Naht.
  - **NICHT** Virtualisierung (Kostenquelle = Re-Parse, nicht DOM). **NICHT** „plain bis finalize" — [:967](src/renderer/src/ChatView.tsx#L967) hat keinen `state`-Check, Streaming rendert schon live → das zu bauen wäre eine **Regression**.

**Schritt 2 — Politur [✅ ERLEDIGT 2026-06-23, verify 653, Reviewer PASS — [[lessons/chat-syntax-highlighting]]].** Syntax-Highlighting (heute keins: `MarkdownIt` ohne `highlight`-Callback [:28](src/renderer/src/ChatView.tsx#L28), keine Lib im `src/`) — **nur der Highlight-Pass** auf `state==='done'` gaten (läuft nie auf halboffenem ```-Fence) + Code-Block-**Copy + Sprach-Label**. Token-Gate-Sorge erst hier: Highlight-Farben als **Theme-Tokens** (keine hartkodierten Hex).

**Notiert, NICHT jetzt (memo greift hier strukturell nicht):** O(n²)-Reparse der *einen streamenden* Bubble (Text ändert sich pro Token) + Autoscroll-Reflow pro Token ([:301](src/renderer/src/ChatView.tsx#L301)) — beide bounded/vorbestehend; falls je zäh: ein **Render-Throttle** (rAF / ~50 ms) deckt beides, kein Plain-Snap. **Erledigt (nicht nachbauen):** Promotions-Loop-UI ist gebaut (`GehirnView`).
**Prämisse-Check-Gewinn (nicht nachbauen):** das Audit „SpriteDebug verstecken" ist **stale** — `SpriteDebug` ist das **produktive Maskottchen** (Figur+Sprechblasen+Mood); blind versteckt man das Maskottchen. Echtes (kleines) Rest-Item: nur `sprite-debug__controls` + Roh-Label „(manuell)" hinter `import.meta.env.DEV`. **Gestrichen:** ARIA-Tab-Rollen (Single-User, kein a11y-Wert). **Schon gelöst (keine Funde):** Code-Block-/Lang-Text-Overflow, Enter/Shift+Enter-Eingabe, Escape-schließt-Overlays.

---

## 📌 Das Kernmuster (gilt über ALLE Audits)

Drei systemische Befunde ziehen sich durch das ganze Projekt — sie sind wichtiger als jeder Einzelpunkt:

1. **„Versprochen ≠ erzwungen"** — Leitplanken existieren als Prompt-Text/Doku/Frontmatter, aber die
   technische Durchsetzung fehlt oder greift nur auf einem Nebenpfad. Sechs unabhängige Belege:
   Schutzpfade nur im Auto-Apply · Reviewer nicht wirklich read-only (Bash aktiv) · Trainings-Score
   faktisch 100 % Judge statt 60 % objektiv · PixelLab-MCP umgeht das Tool-Gating · Index-First nur
   eine Markdown-Bitte ohne Aufrufer · Auto-Write-back ins Gehirn existiert nicht.
2. **Das Herzstück ist ungetestet** — [ipc.ts](src/main/ipc.ts) (1267 Z.) trägt alle 3 Self-Steering-Loops
   + den Training-Runner und hat **0 Tests**. 245 grüne Tests messen die Peripherie (reine Parser). Das
   grüne Gate trügt genau dort, wo Code sich künftig selbst ändert.
3. **Fast kein echtes Rollback/Undo** — kein `merge --abort`, kein Post-Apply-Revert, kein
   Worktree-Cleanup bei Stop, Verlauf ohne SHA/Diff/Reason. Für unbeaufsichtigte Autonomie der
   gefährlichste Mangel.

> **Gegenmaßnahme als Projekt-Regel:** *„Jede Leitplanke braucht einen Test, der ihre Umgehung
> beweist-und-scheitert."* — siehe auch Teil 4.1 (Hooks als deterministische Durchsetzung).

> ⚠️ **SOFORT, unabhängig von allem:** Der **PixelLab-Key** lag im Audit-Transkript offen + liegt im
> Klartext in `.mcp.json` → **rotieren** und auf `PIXELLAB_API_KEY`-env (`.env`, schon gitignored)
> umstellen. (Wert wird hier bewusst nicht genannt.)

---

# TEIL 1 — Voll-Audit: 6 Code-Bereiche

Format je Befund: **Impact / Aufwand** · Kurz-Fix. (Volle Begründungen + Zeilenrefs in den Audit-Outputs.)

## 1.1 Self-Steering (G5.1–G5.5) — Note **B-**
*Beeindruckende Worktree-Isolation, Doer≠Judge, Defense-in-Depth beim Auto-Apply — aber Leitplanken umgehbar, kein Rollback, Loops ungetestet. Noch nicht autonomie-reif.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | Schutzpfad-Guard NUR im Auto-Apply — fehlt bei manuellem Apply UND in beiden Loops | hoch/niedrig | `touchesProtectedPaths` auch bei manuellem Apply prüfen + Warnung; `.env*`/`.mcp.json` hart blocken |
| 2 | Reviewer NICHT read-only — Bash bleibt aktiv (`tools:`-Frontmatter wird ignoriert) | hoch/niedrig | Bash in `disabledTools` für Reviewer/Decider/Planner/Judge; eine `readOnlyDisabledTools()`-Quelle |
| 3 | Merge-Konflikt lässt `main` halb-gemergt zurück, kein `git merge --abort` | hoch/mittel | bei `!merged` sofort `merge --abort` + Cleanup; Branch vor Merge gegen main aktualisieren |
| 4 | Kein Rollback NACH dem Apply — einmal gemergt+gepusht ist es weg | hoch/mittel | Pre-Merge-SHA im Verlauf speichern, „Rückgängig"-Knopf; push-Fehler differenzieren |
| 5 | Gesamte Loop-Orchestrierung (G5.4/G5.5) ungetestet — nur Parser haben Tests | hoch/hoch | Loop-Kern als reine `runStep(deps)`-Funktion extrahieren, Zustandsübergänge mit Fakes testen |
| 6 | Stop grobkörnig — `runGate` hört nicht auf AbortSignal, npm-Prozess verwaist | mittel/mittel | AbortSignal an `runGate`, spawn-Child killen (Windows ggf. `taskkill /T`) |
| 7 | `selfSteer`-Singleton + `current`-Slot: Race bei überlappenden IPC-Aufrufen | mittel/mittel | Zustandsautomat (idle/running/gated/reviewed/applying), ungültige Übergänge ablehnen |
| 8 | Auditierbarkeit dünn — Verlauf ohne Diff/Commit-SHA/Reason/perStep | mittel/mittel | Eintrag um `mergeSha, pushed, stoppedReason, perStep[], diffSnapshot` erweitern |
| 9 | Decider-Endlosrisiko — nur Cap 8 + Prompt-Bitte gegen Wiederholung | niedrig/mittel | verworfene Titel mitführen, bei 2× gleichem Schritt auto-DONE; Diff-Zuwachs-Check |
| 10 | Main-Änderungen ohne erzwungenen Neustart (Dev nur reload) | niedrig/niedrig | bei Main/Preload-Diff klar „Neustart zwingend" + echten Prozess-Neustart anbieten |

## 1.2 Training / XP — Note **C+**
*Doer≠Judge echt & live belegt, ehrliches Level-Modell — aber die tragende objektive Metrik fehlt im Code, keine Generalisierung, Brain wuchert. Misst nicht das eigentliche Können.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | Objektive Metrik (`sprite_diff`) NICHT im Score — faktisch **100 % LLM-Judge** | hoch/mittel | Score = `0.6*objektiv + 0.4*Judge`; beide PNGs liegen vor; objScore+judgeScore protokollieren |
| 2 | Score-Fallback `?? 50` verfälscht das rollende Level-Fenster | hoch/niedrig | bei `parseScore===null` Lauf als invalid markieren, NICHT als 50 zählen ([ipc.ts:1202](src/main/ipc.ts#L1202)) |
| 3 | Keine Generalisierung — eine fixe Referenz statt held-out-Pool | hoch/mittel | Referenz-Pool in `request.json`, pro Lauf zufällige held-out-Referenz, Level nur auf Holdout |
| 4 | Brain-Destillation fehlt — `appendBrain` hängt Roh-Judge-Text an (Bloat) | hoch/mittel | Cap + Destillations-runQuery (1–3 Heuristiken), Roh-Text nur in `stats.json` |
| 5 | Eval misst Einzel-pixflux statt Können (Werkzeugwahl/Pipeline) | hoch/hoch | Producer-Schema + `generatePixflux` um `color_image/outline/shading` erweitern; Werkzeugwahl = Teil der Eval |
| 6 | Backend-Scores (44–51) < manueller Lauf (60) — Ursache im Setup | mittel/mittel | Default ≥96 px, Korrektur-Iteration (Inpaint), Best-of-K |
| 7 | Multi-Specialist: nur PixelLab-Pfad hartkodiert, kein aseprite-Backend | mittel/hoch | `runner:`-Frontmatter (pixellab/aseprite/code), Domain-Weiche, Metrik je Domain |
| 8 | `note` in `stats.json` = Roh-Judge-Anfang (Mojibake, mid-sentence) | niedrig/niedrig | 5 Kriterien-Scores parsen, `note` = sauberes 1-Satz-Fazit |

## 1.3 Tools / Agents / PixelLab / MCP — Note **B-/C+**
*Tool-Sicherheitsmodell für Built-ins korrekt & getestet (kein Bash, deaktiviert = wirklich gesperrt) — aber MCP umgeht das Gating, ist unsichtbar, Rumpf-Werkzeugkiste, keine Kostentransparenz.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | In-process-PixelLab-MCP umgeht `disabledTools`-Gating komplett (auto-allow) | hoch/niedrig | `canUseTool` prüft Tool-ID gegen `disabledTools` VOR Auto-Allow ([ipc.ts:210](src/main/ipc.ts#L210)) |
| 2 | MCP-Server + Skills in Werkzeuge-Ansicht nur Platzhalter („kommt noch") | hoch/mittel | `ToolsApi.list` um MCP-Tools (`kind:'mcp'`) + Skills (`kind:'skill'`) erweitern, schaltbar |
| 3 | Chat-PixelLab nutzt nur 3 von 8+ Fähigkeiten — kein Inpaint/Skeleton/8-Richtungen/Spritesheet/GIF | hoch/mittel | Inpaint + Export-Tool (Spritesheet + animiertes GIF) zuerst; danach 8-Richtungen/Skeleton |
| 4 | Kosten-/Guthaben-Transparenz fehlt komplett im Chat-Flow | mittel/niedrig | `usage.usd` durchreichen + im Tool-Result anzeigen; `get_balance`-Tool |
| 5 | Rückgabe-Vertrag, `effort`- & `tools`-Frontmatter beim Chat-Agenten nicht durchgesetzt | mittel/mittel | `loadAgentDefinition` um `effort`+`tools` erweitern, in `runQuery` anwenden |
| 6 | Pro Chat-Send neuer MCP-Server + Lauf-Ordner — auch ohne PixelLab-Bezug | niedrig/niedrig | nur einhängen wenn Key vorhanden + Tool nicht deaktiviert; Server cachen |
| 7 | `pixellab-meister` REST/Bash-Fallback ist im Chat tot (Bash gesperrt) | mittel/niedrig | chat-spezifischer Prompt, der GENAU die 3 vorhandenen Tools nennt, Bash-Fallback ausschließt |

## 1.4 Architektur / IPC / Security / Engine — Note **B+**
*Vorbildliche IPC-Disziplin (contextIsolation, getypte Bridge, Input-Validierung, Pfad-Traversal abgesichert, Secrets nicht im Repo) — Schwächen in Renderer-Härtung, Session-Modell, Verklemmungs-Bug, cwd-Confinement.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | Keine Content-Security-Policy + `sandbox:false` im Renderer | hoch/niedrig | strikte CSP via `onHeadersReceived` (Dev: Vite-HMR-Origin erlauben); `sandbox:true` erwägen |
| 2 | Global blockierendes `current`-Session-Modell — Chat tot während Training/Self-Steering | hoch/hoch | getrennte Slots mit Priorität ODER Mini-Queue; mind. busy-Antwort mit Grund/ETA |
| 3 | Session-Slot verklemmt durch synchronen Wurf VOR dem `try/finally` (~6 Handler) | hoch/niedrig | `current=session` als erste Zeile vor `try`; `withSession()`-Wrapper ([ipc.ts:584](src/main/ipc.ts#L584)) |
| 4 | `cwd` unbeschränkt setzbar — Agent operiert dort mit Write/Edit/Bash | mittel/mittel | Bestätigung bei „gefährlichen" Wurzeln; bypassPermissions an sichtbaren Banner koppeln |
| 5 | PixelLab-Key über eingebettetes Terminal (volles env) + Chat-`Read` erreichbar | mittel/mittel | `Read/Grep` auf `.mcp.json`/`.env*` zentral in `canUseTool` blocken; Key aus App-Config statt cwd |
| 6 | `bypassPermissions`+`allowAll` umgeht `canUseTool`; Web bleibt für read-only-Rollen offen | mittel/niedrig | eine `readOnlyDisabledTools()`-Quelle; prüfen ob Reviewer/Decider/Judge Netz brauchen |
| 7 | Self-Steering-State leak bei Stop; Einzellauf schreibt keinen Verlauf | mittel/mittel | `agent:stop` räumt Worktree + `selfSteer=null` + „aborted"-Eintrag; Einzellauf in Verlauf |
| 8 | Renderer-Listener ohne Truncation — roher `PermissionRequest.input` an die UI | niedrig/niedrig | Tool-Input für Anzeige im Main kürzen; IPC-Payload-Größe deckeln |
| 9 | Kein zentrales Logging/Telemetrie für Fehlerpfade im Main | niedrig/mittel | schmaler Main-Logger (Datei in userData, Level+Zeit, secret-frei) |

## 1.5 UI / UX — Note **C+/B-**
*Self-Steering- & Training-Views sind Vorzeige-reif (Live-Feedback) — aber NULL Fokus-Stile, gebrochene Farb-Tokens (Gate-relevant!), Debug-UI im Produktiv-Chat, schwache Chat-Zustände.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | Keine sichtbare Tastatur-Fokussierung im GESAMTEN Renderer (0 `:focus`) | hoch/niedrig | globaler `:focus-visible`-Stil in App.css (Tokens `--c-cyan`/`--ow` existieren) |
| 2 | Token-Versprechen gebrochen — `--text-dim`/`--c-orange` undefiniert, `#fff`/Diff-Farben hartkodiert | hoch/mittel | fehlende Tokens je Theme definieren; `--on-accent`, `--diff-add/--diff-del` |
| 3 | Debug-UI (`SpriteDebug`-Buttons) wird in den Produktiv-Chat ausgeliefert | mittel/niedrig | hinter `import.meta.env.DEV` legen oder entfernen |
| 4 | Chat: kein Live-Region, kein „nach unten"-Knopf, erzwungenes Auto-Scroll | hoch/mittel | Auto-Scroll nur wenn unten; `aria-live=polite`/`aria-busy`; „Neue Antwort ↓"-Button |
| 5 | Schwache Fehlerzustände, kein Retry — `[Fehler: …]` als normale Bubble | mittel/mittel | eigene Fehler-Bubble (`--st-err`) + „Erneut senden"-Button |
| 6 | Auffindbarkeit mächtiger Modi (Self-Steering, Anhänge, Agent-Wahl) gering | mittel/mittel | leerer Chat-Zustand mit Beispiel-Karten; einmalige Self-Steering-Erklärung |
| 7 | Kein `prefers-reduced-motion` trotz Dauer-Animationen (`training-pulse` infinite) | niedrig/niedrig | `@media (prefers-reduced-motion: reduce)`-Block |
| 8 | Inkonsistente Empty-/Error-/Platzhalter-Zustände; interne Schrittnummern in UI | mittel/mittel | gemeinsamer `<EmptyState>`-Baustein; Roadmap-Texte raus |

## 1.6 Build / Infra / Tests / Cross-Platform — Note **B-/C+**
*Vorbildliche Pure-Function-Tests (245 grün), Gate-0.4 hält, Secrets nie im Repo — aber das Herzstück ungetestet, keine CI, kein engines-Pin, Live-Key im Klartext.*

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | [ipc.ts](src/main/ipc.ts) (1267 Z. Orchestrierung) hat **NULL Tests** | hoch/hoch | Entscheidungslogik in reine Funktionen ziehen + Tabellen-Tests (s. Self-Steering #5) |
| 2 | Live-PixelLab-Key im Klartext in `.mcp.json` im Arbeitsordner | hoch/niedrig | **rotieren** + `PIXELLAB_API_KEY`-env; gitleaks/pre-commit-Hook |
| 3 | Keine CI — Gate läuft nur lokal, auf einer Maschine, vor dem Laptop-Wipe | hoch/niedrig | GitHub-Action `npm ci && verify && build` auf windows-latest UND ubuntu-latest |
| 4 | Kein `engines`-Pin/.nvmrc — Node 24 lokal vs. Electron-31-Node 20 („build-grün-trügt") | mittel/niedrig | `engines.node ~20` + `.nvmrc`; CI auf dieser Version |
| 5 | Kein gepacktes Release (keine .exe/AppImage) | mittel/mittel | electron-builder (Win portable/NSIS, Linux AppImage) + `npm run dist` |
| 6 | `runQuery` (echter SDK-Call) + IPC-Validierung end-to-end ungetestet | mittel/mittel | Traversal-Guard als reine Funktion testen; Abort/Error-Verzweigung mit Fake-async-iterable |
| 7 | `selfsteer.ts` git/spawn-Wrapper Fehlerpfade ungetestet (Worktree-Leak) | niedrig/mittel | spawnSync injizierbar machen, Push-/Remove-Fehler testen |

---

# TEIL 2 — Gehirn / Memory / Retrieval — Reifegrad **Mittel**

*Gespalten zwischen „gebaut" und „versprochen". Die Lese-/Schreib-/Visualisierungs-Schicht ist real & sauber; die „intelligente", selbsttätige Mechanik ist überwiegend Markdown-Konvention statt Code.*

**Was WIRKLICH gebaut ist:**
- ✅ **G3-Graph echt** — [vault.ts:123](src/main/vault.ts#L123) `buildVaultGraph` parst `[[Wikilinks]]`, echte Insights (isolierte Seiten, Hubs, brokenLinks); [VaultGraph.tsx:61](src/renderer/src/VaultGraph.tsx#L61) volle Fruchterman-Reingold-Kraftsimulation.
- ✅ **G4 real verdrahtet** — [ipc.ts:69](src/main/ipc.ts#L69) `readAppBrainCore()` hängt `core.md` bei jeder Dashboard-Anfrage + allen Self-Steering-Phasen an.
- ✅ Pfadsicherheit sauber (`resolveVaultPath`, `html:false`), area-Skopierung durchgängig.
- ✅ Inhaltsdisziplin reif: `core.md` schlank (~1,3 KB), `index.md` 100 % mit Platte synchron, Wikilink-Integrität fast makellos (1 toter Link/97), Lessons kurz.

**Lücken (durchweg die AKTIVEN, selbsttätigen Schichten):**

| # | Befund | I/A | Fix |
|---|--------|-----|-----|
| 1 | **app-brain/ ist VERALTET** — `architecture.md` kennt `selfsteer/decider/planner/in-process-MCP` mit 0 Treffern; `capabilities.md` auf 2026-06-14 ohne Training-Backend/Anhänge | hoch/**niedrig** | beide JETZT nachziehen; mittelfristig beim Self-Steering-Abschluss verpflichtend updaten |
| 2 | `appendBrain` schreibt Roh-Judge-Text in brain.md + stats.json (widerspricht „knapp halten") | hoch/mittel | echte Destillation oder nur stats.json; 5 Roh-Zeilen aus pixellab-meister/brain.md löschen |
| 3 | **Index-First ist Hoffnung, kein Mechanismus** — `search_brain.py` hat 0 Code-Aufrufer; nur `core.md` geht real an den Agenten, NICHT der Index | hoch/mittel | `search_brain` als in-process-MCP-Tool exponieren UND/ODER `index.md` in `readAppBrainCore` |
| 4 | **/dream hat keine ausführbare Substanz** — reines Command-Markdown, kein `dream.py` | hoch/mittel | deterministischen Kern als Skript (Index-Neubau, Staleness, brokenLinks) — s. Teil 4.3 |
| 5 | **Drei isolierte Gehirne, kein Auto-Write-back** — `selfsteer.ts` schreibt 0×, `training.ts` nur ins Silo | hoch/mittel | nach Self-Steering-/Trainings-Lauf Lesson-/Daily-Stub in vault/ (`writeVaultFile` existiert) — s. Teil 4.4 |
| 6 | Retrieval = reines Token-grep, keine Embeddings — und NICHT messbar (kein recall@5) | mittel/hoch | Graph-Expansion als 2. grep-Stufe + Golden-Set; Embeddings erst danach — s. Teil 4.7 |
| 7 | Toter Link `[[self-steering-gui-endstate]]` (3×) + fehlende daily/2026-06-15.md | niedrig/niedrig | vault-Seite anlegen oder Verweise umbiegen; /handover-Daily nachtragen |

**Einordnung:** Das verschärft das Kernmuster. Am gefährlichsten ist **#1 (stale app-brain)**, weil
*selbstverstärkend*: stale Karte → falsche Selbst-Änderung → noch stärker stale. Der **billigste,
höchstwirksamste Hebel des ganzen Projekts** liegt hier (app-brain nachziehen + 2 Mini-Fixes = hoher
Impact, niedriger Aufwand) und gehört VOR teurere Feature-Arbeit.

---

# TEIL 3 — Synthese: Top-Hebel · Quick-Wins · Big-Bets · Risiken

## 🎯 Top-Hebel (hoher Impact, meist niedriger Aufwand)
1. **app-brain/ nachziehen** + 2 Mini-Fixes (Roh-Zeilen, toter Link) — *billigster Top-Hebel überhaupt* (Gehirn)
2. **PixelLab-MCP ans `disabledTools`-Gating koppeln** — macht „deaktiviert = gesperrt" für die einzigen kostenpflichtigen Tools wahr
3. **`touchesProtectedPaths` auch bei manuellem Apply + Loops** + `.env*`/`.mcp.json` hart blocken
4. **Bash für Reviewer/Decider/Planner/Judge sperren** + `tools:`-Frontmatter auswerten (Doer≠Judge sonst Fassade)
5. **`current=session` vor `try`** / `withSession()` — beseitigt den Busy-Verklemmungs-Bug
6. **Strikte CSP** via `onHeadersReceived` + Markdown-Sanitizing
7. **Globaler `:focus-visible`-Stil** — macht das Cockpit schlagartig wirklich tastaturbedienbar
8. **Objektive Trainings-Metrik** `0.6*objektiv + 0.4*Judge` verdrahten
9. **Minimale CI** (windows + ubuntu) + `engines.node`-Pin — validiert Backup vor Wipe, nimmt M7 vorweg
10. **PixelLab-Key rotieren** + auf env umstellen · **`applyChange` gegen Merge-Konflikt härten** + Pre-Merge-SHA

## ⚡ Quick-Wins (1–2 Sessions, chirurgisch)
✅ MCP-Gating · ✅ `:focus-visible` · ✅ fehlende Farb-Tokens + `#fff`/Diff → Tokens · ✅ Bash in `disabledTools`
(eine Quelle) · ✅ `current=session` vor try · ⬜ Score-Fallback-50 abschaffen · ⬜ Key rotieren+env ·
⬜ `usage.usd` durchreichen (Kostenanzeige) · ⬜ SpriteDebug hinter DEV-Flag · ✅ `prefers-reduced-motion` ·
✅ ToolsView-Platzhaltertexte raus · ⬜ CSP setzen · ⬜ **app-brain nachziehen + Roh-Zeilen löschen + toten Link fixen**.

## 🏗️ Big-Bets (Aufwand, aber Voraussetzung für echte Autonomie)
1. **Loop-Logik aus ipc.ts** in reine, injizierbare, getestete Funktionen (`stepOutcome` + Loop-Treiber) — das ungetestete Herzstück absichern
2. **Self-Steering-Zustandsautomat** (idle/running/gated/reviewed/applying) mit sauberem Stop/Rollback/`merge --abort` + Pre-Merge-SHA
3. **Belastbarer Audit-Trail** (mergeSha, pushed, stoppedReason, perStep, Diff-Snapshot) — aufklappbar in der UI
4. **Training → echter Multi-Specialist-Loop**: Domain-Weiche, held-out-Pool, wirksame PixelLab-Parameter, Inpaint-Korrektur, Brain-Destillation
5. **Chat von Hintergrund-Jobs entkoppeln** (getrennte Slots/Queue) — gegen das global blockierende `current`-Modell
6. **PixelLab-Werkzeugkiste cockpit-tauglich**: Spritesheet+GIF-Export, Inpaint, 8-Richtungen/Skeleton

## ⚠️ Risiken
- **BUDGET:** Self-verbessernde App + kostenpflichtige Calls ohne Abschaltbarkeit + ohne Kosten-Feedback → Geld verbrennen unbemerkt.
- **SICHERHEIT/AUTONOMIE:** Leitplanken technisch löchrig → App kann eigene Leitplanken/Secrets überschreiben; prompt-injizierter Reviewer kann via Bash committen/pushen.
- **UNRÜCKHOLBARKEIT:** kein `merge --abort`/Undo/Pre-Merge-SHA → ein Konflikt lässt main halb-gemergt; Auto-Apply+Push ist weg.
- **FALSCHES GRÜN:** Gate misst nicht die Loops → Regress am Herzstück fällt durch jedes Gate.
- **BACKUP-FALLE:** Live-Key im Klartext + Laptop-Wipe + GitHub-Backup; kein gitleaks-Netz.
- **CROSS-PLATFORM-BLINDFLUG:** keine CI, kein engines-Pin → Node 24 lügt gegen Electrons Node 20.
- **SELBST-VERBESSERUNGS-PARADOX:** Genau die für Autonomie nötigen Eigenschaften (harte Leitplanken, Rollback, getestete Loops, Audit-Trail) sind heute die schwächsten Stellen. *Die Autonomie-Leiter nicht höher bauen als das Sicherheitsnetz trägt.*

## 🔭 Prognose
Mit den Quick-Wins springt das Projekt in **wenigen Sessions** von „beeindruckender Happy-Path-Prototyp"
zu „verteidigbarem, schaltbarem, abgesichertem Cockpit" — die Fixes sind chirurgisch auf sauberer
Architektur. Der Sprung zu **vertrauenswürdiger Autonomie** (G5-End-Vision) hängt aber an den 3 Big-Bets
a/b/c (getestete Loops · Zustandsautomat+Rollback · Audit-Trail). Reihenfolge: Quick-Wins → Training auf
ehrliche Metrik+held-out+Destillation → ipc.ts-Extraktion+Loop-Tests+Zustandsautomat **bevor** mehr
Auto-Apply. *Der Unterschied zwischen „cooles Demo" und „verlässliches selbst-verbesserndes Werkzeug"
liegt fast vollständig in Durchsetzung, Tests des Kerns und Rollback — nicht in mehr Features.*

---

# TEIL 4 — Frische Ideen aus dem Wissensarchiv (NEU)

> Cross-Referenz: was die Anthropic-Workshops + die 3 GitHub-Repos (ECC, Karpathy, llm_wiki) lehren,
> gegen den heutigen GUI-Stand gespiegelt. Jede Idee: **Erkenntnis (Quelle) → GUI-Bezug → Aktion.**
> Diese Ideen ergänzen die Audits — sie kommen aus „was ist State-of-the-Art", nicht aus dem Code-Review.

## 4.1 Enforcement OHNE Code: Claude-Code-Hooks ⭐
**Erkenntnis (E2 + ECC/R1):** Hooks (`settings.json`) sind deterministische Event-Automation —
`PreToolUse`/`PostToolUse`/`SessionStart`/`Stop`; **Exit-Code 2 blockt** (stderr → Claude); stdout von
`SessionStart`/`UserPromptSubmit` landet im Kontext. ECC nutzt Hooks für „Secrets blocken" + „SessionStart
lädt Kontext". **GUI-Bezug:** Das Projekt hat **0 Hooks** (verifiziert) — und genau die „versprochen ≠
erzwungen"-Lücken sind großteils mit Hooks *deterministisch* schließbar, ohne ipc.ts-Umbau:
- **`SessionStart`-Hook lädt `vault/index.md`** in den Kontext → schließt Gehirn-Lücke #3 (Index-First) ohne Code.
- **`PreToolUse`-Hook blockt `Read/Write/Edit` auf `.env*`/`.mcp.json`** (Exit 2) → schließt die Secret-Lese-Lücke (Arch #5) hart statt per Prompt-Bitte.
- **`PreToolUse`-Hook = gitleaks/`Bearer <uuid>`-Scan** vor Commit → Backup-Falle entschärft.
- **`PostToolUse`-Hook** Auto-Format/typecheck nach Edit → billiges Gate.

**Aktion:** `.claude/settings.json` um diese 3–4 Hooks erweitern. *Niedriger Aufwand, hoher Hebel gegen
das Kernmuster.* (Hooks gelten für den Orchestrator/Claude-Code-Pfad; für den GUI-Chat-Agenten bleibt die
`canUseTool`-Sperre der Weg — beide kombinieren.)

## 4.2 Agent-native Verifikation (`data-verify` + Playwright MCP) ⭐
**Erkenntnis (V6 „How we Claude Code"):** Verifikation **ins Artefakt einbetten** — Komponenten
publizieren ihren State in den DOM (`data-verify`-Attribute: `total/done/active`) statt ihn zu scrapen;
pro Komponente **Schemas · Fixtures · Invarianten · Probes**; **3 Oberflächen** (human-Dashboard /
agent-first via Playwright MCP / headless CI `run verify`). Das Cloud-Code-Team zeichnet so faktisch alle
Frontend-Änderungen auf. **GUI-Bezug:** Self-Steering verifiziert heute NUR via `npm run verify`
(typecheck/lint/test) — es kann **eine UI-Änderung nicht visuell/verhaltensmäßig prüfen**. Für eine
*sich selbst ändernde GUI* ist das die größte Lücke: die App ändert ihr eigenes Frontend, aber das Gate
„sieht" das Frontend nicht. Kein `data-verify`, kein Playwright (verifiziert).

**Aktion:** (1) React-Komponenten `data-verify`-Attribute geben (Tab-Zustand, Stream-Status, Self-Steer-Phase).
(2) **Playwright MCP** einbinden (der eine MCP, der sich für UI-Projekte fast immer lohnt) → Self-Steering
kann nach einer UI-Änderung den Renderer headless öffnen, `data-verify` lesen, Screenshot machen, gegen
Invarianten prüfen. (3) Mittelfristig Verifikations-Clips ablegen (Audit-Trail, deckt sich mit Big-Bet #3).
*Das macht das Self-Steering-Gate erst für UI-Änderungen ehrlich.*

## 4.3 Echtes Dreaming: /dream als Multi-Agent-Job ⭐
**Erkenntnis (V5 „Agents that remember" + llm_wiki/R3):** Dreaming = **asynchroner Multi-Agent-Batch**
— Orchestrator spawnt **1 Subagent pro Session/Transkript**, **exhaustive by design**, tut
Fact-Checking/Anreichern/Dedupe/Staleness + baut **Index-Datei mit Slugs**; **non-destruktiv** (Output-Store
+ Diff + Human-Review). llm_wiki liefert den lokalen Bauplan: Ingest (analyze→generate), 4-Signal-Graph,
Index/log/schema. **GUI-Bezug:** [dream.md](.claude/commands/dream.md) ist reines Command-Markdown ohne
ausführbare Substanz (Gehirn-Lücke #4). Dabei sind die Bausteine schon da (`buildVaultGraph`,
`parseTitle/parseArea/listMarkdownFiles`).

**Aktion:** Deterministischen Kern als Skript bauen (analog `search_brain.py`): `index.md` regenerieren,
isolierte Seiten + brokenLinks + fehlende `area:` + Staleness (mtime vs. git) als Report — **verifizierbar
gegen die echten `buildVaultGraph`-Insights**. Den LLM-Teil (Dedupe/Anreichern) als Multi-Agent-Lauf
(1 Subagent pro neuer Lesson/Daily), non-destruktiv (Plan/Diff zeigen → bestätigen → anwenden). *Genau das
Workflow-Muster, das die App ohnehin schon für Audits nutzt.*

## 4.4 Write-back / Continuous Learning („Instinct") ⭐
**Erkenntnis (ECC/R1 + V5):** ECC „Instinct v2" extrahiert High-Confidence-**Muster aus der
Session-History** → speichert sie als wiederverwendbare **Skills** (`/instinct-export`, `/evolve`) →
selbstverbessernder Workflow. V5: „beim Schreiben großzügig, Dreaming räumt später auf." **GUI-Bezug:**
Der versprochene Compound-Effekt fehlt — `selfsteer.ts` schreibt 0× ins Gehirn, `training.ts` nur ins Silo
(Gehirn-Lücke #5). Erkenntnisse aus Läufen versickern.

**Aktion:** Automatische **Write-back-Brücke**: nach jedem Self-Steering-/Trainings-Lauf einen
Lesson-/Daily-Stub in vault/ schreiben (Outcome+Verdict+Score, `writeVaultFile` ist da, pfadsicher) →
von /dream (4.3) kuratiert. Mittelfristig ein „Instinct"-Schritt, der wiederkehrende Muster zu Skill-Kandidaten
verdichtet (CLAUDE.md nennt „Skill-Kandidaten via /dream" — hier wird es real). *Schließt die Lernschleife,
ohne den Menschen aus der Qualitätskontrolle zu nehmen.*

## 4.5 Training als echtes Hill-Climbing (Eval-Handwerk)
**Erkenntnis (V2 + V4 „Evals for taste"):** Eigene Evals statt Benchmarks; **Grader mischen** (Code-deterministisch
+ Judge + selten Human); **Judge: erst Gründe, dann Score** (autoregressiv — ✅ schon umgesetzt);
**Multi-Judge-Consensus** (best-of-3) für Determinismus; **Pairwise Comparison** wenn „besser" schwer
definierbar; **Kalibrierungs-Anker für 0 UND 5**; **Saturation** erkennen; **Judges überwachen** (Judge gab
mal 5/5 für ein nicht existierendes Bild). **GUI-Bezug:** Training ist ein Hill-Climbing-Harness, nutzt aber
nur Einzel-Judge ohne deterministischen Grader (Training-Lücke #1) und ohne held-out (#3).

**Aktion (ergänzt Teil 1.2):** (a) deterministischer Grader = `sprite_diff` in den Score (#1). (b)
**Multi-Judge-Consensus** für die subjektive Hälfte (das Workflow-„adversarial verify"-Muster: 3 Judges →
Mehrheit). (c) **Pairwise** „Lauf N vs. bester bisheriger Lauf — besser?" als zusätzliches Signal gegen
Judge-Drift. (d) Anker für 0 UND 5 im Judge-Prompt. (e) Saturation-Hinweis, wenn Scores über K Läufe nicht
mehr streuen. (f) **Eval-first** auch beim Bau neuer Specialists (E3: „Create evaluations BEFORE writing docs").

## 4.6 Kontextverwaltung & Code-Ausführung
**Erkenntnis (V2 ⭐):** **„Code-Ausführung > Daten in den Kontext"** ist DER Token-Hebel (im Talk
>200k → drastisch runter). Foundational Tools zuerst: **bash, Dateisystem, To-Do, Websuche**. Progressive
Disclosure via Skills (System-Prompt 400→15 Zeilen). **GUI-Bezug — echte Spannung:** Der Chat-Agent hat
**bewusst kein Bash** (Sicherheit, User-Entscheid) — verliert damit aber den #1-Kontext-Hebel. Das
**in-process-MCP-Muster ist genau die richtige Auflösung**: spezifische Fähigkeiten als Tools geben, ohne
volles Bash, Key bleibt im Main. Das ist bereits der gute Mittelweg — nur unterausgebaut.

**Aktion:** (1) Das in-process-MCP-Muster als bewusste Strategie dokumentieren (Lesson) und ausbauen statt
Bash zu öffnen: z. B. ein **sandboxed „run_python"-Tool** für Daten-/Datei-Aufgaben (Script schreiben →
nur Ergebnis lesen) mit cwd-Confinement — der Token-Hebel ohne die Bash-Gefahr. (2) **Progressive Disclosure**
auf die Trainings-Brains anwenden (heute wird brain.md komplett bei JEDER Aufgabe geladen → Bloat; stattdessen
Kern + on-demand-Detail). (3) Kontext-Hygiene-Regeln aus CLAUDE.md sind gut — bei wachsenden Artefakten
(stats.json/runs/Verlauf) Größen-Cap ergänzen (Audit-Meta-Lücke #5).

## 4.7 Retrieval-Ausbau: der llm_wiki-Pfad
**Erkenntnis (R3 llm_wiki):** Hybrid-Suche = **Keyword + optional Vektor (LanceDB) + Graph-Expansion**;
**4-Signal-Relevanz** (Links, Source-Overlap, Adamic-Adar, Type-Affinity); Louvain-Communities; „Graph
Insights" (überraschende Verbindungen + Wissenslücken). **GUI-Bezug:** Retrieval ist reines Token-grep
(Gehirn-Lücke #6); der Graph ist gebaut, wird aber NICHT fürs Retrieval genutzt.

**Aktion (Reihenfolge = eigene Decision):** (1) **Graph-Expansion als 2. grep-Stufe** — `search_brain`
findet Top-Seiten, dann 1-Hop entlang der schon berechneten `buildVaultGraph`-Kanten nachladen (billig, nutzt
Vorhandenes). (2) **Golden-Set** (15 Fragen → erwartete Top-Seiten) als `recall@5`-Test → macht „grep
schwächelt" objektiv. (3) **Erst dann** lokales Embedding-Sidecar (sqlite-vec/lokales Modell, kein Cloud-Key)
über dieselbe `search_brain`-Schnittstelle. *Optional langfristig: vault/ direkt in ein llm_wiki spiegeln →
MCP-abfragbar.*

## 4.8 Weitere Hebel aus dem Archiv
- **Interview-getriebene Spec (V6, Bitter Lesson):** Claude `ask_user_question` nutzen lassen, statt vorab
  alles zu spezifizieren. **GUI:** ein „interview me"-Modus / der `planner` interviewt vor dem Plan
  (neue Features, Trainings-Aufträge). Niedriger Aufwand, bessere Specs.
- **Spec/Design als HTML (V6):** mehrere Design-Richtungen als anklickbares HTML statt langer Markdown
  (>200 Zeilen liest niemand). **GUI:** für UI-Iterationen + die `spec.md`-Schwergewichte.
- **Modell-Hebel (V4):** „stärkeres Modell + simpler Prompt" schlägt oft Prompt-Tuning. **GUI:** schon
  beherzigt (Opus-Orchestrator, Vision für Art) — bei schwachen Trainings-Backend-Scores zuerst Modell/Setup
  prüfen, nicht nur Prompt.
- **`/fewer-permission-prompts` (E2):** Allowlist aus echten Sessions generieren — CLAUDE.md nennt es als
  späteren Schritt; nach ein paar Sessions ziehen.
- **Workarounds für Modell-Marotten als „temporär" markieren (V1 „context anxiety"):** bei Modellwechsel
  löschen (Bitter Lesson für Harnesses). **GUI:** relevant für die Self-Steering-/Training-Prompts.
- **Karpathy-Prinzipien (R2):** Think-Before-Coding · Simplicity · Surgical · Goal-Driven — sind schon in
  CLAUDE.md; gut so, beibehalten.
- **Managed Agents als Zukunftspfad (V1):** „Hände vom Gehirn trennen" (Durability, Laptop zuklappen) — die
  lokale Entsprechung ist Big-Bet #5 (Chat von Hintergrund-Jobs entkoppeln). CMA wäre der spätere Migrationspfad
  für die autonomen Loops, falls Durability wichtig wird.

---

# TEIL 5 — Priorisierte Gesamt-Roadmap

**Phase 1 — Quick-Wins + Enforcement (1–2 Sessions, chirurgisch):**
app-brain nachziehen + Roh-Zeilen/toten Link · Key rotieren+env · MCP-Gating · Schutzpfade überall +
`.env*`/`.mcp.json` blocken · Bash für read-only-Rollen · `current=session` vor try · CSP ·
`:focus-visible` · Farb-Tokens · Score-Fallback-50 raus · SpriteDebug DEV-Flag · **Hooks (4.1)** ·
**CI + engines-Pin**.

**Phase 2 — Ehrliches Lernen (Gehirn + Training):**
Index-First erzwingen (4.1/4.3) · Write-back-Brücke (4.4) · /dream-Skript (4.3) · objektive Trainings-Metrik
+ Multi-Judge + held-out + Destillation (1.2/4.5) · Graph-Expansion-Retrieval + Golden-Set (4.7).

**Phase 3 — Autonomie-Fundament (Big-Bets, VOR mehr Auto-Apply):**
ipc.ts-Loop-Logik extrahieren + testen · Self-Steering-Zustandsautomat + `merge --abort` + Pre-Merge-SHA ·
Audit-Trail · **agent-native UI-Verifikation `data-verify`+Playwright (4.2)**.

**Phase 4 — Cockpit-Reife:**
Chat von Hintergrund-Jobs entkoppeln · PixelLab-Werkzeugkiste (Inpaint/Export/Skeleton) + Kostentransparenz ·
gepacktes Release · zentrales Logging · UI-Politur (Chat-Zustände, Empty-States, reduced-motion).

> **Leitsatz für alles:** *Die Autonomie-Leiter nicht höher bauen als das Sicherheitsnetz trägt.*
> Erst Durchsetzung + Tests des Kerns + Rollback — dann mehr Features/Autonomie.

---

## 🆕 Nächster Hebel: Visuelle Selbst-Verifikation (das „Sehen", Stand 2026-06-22)
> Motiv: Der Loop verifiziert **Code** (Gate) + liest den **Diff** (Reviewer), sieht aber das **gerenderte
> Ergebnis** nicht. Für UI-Änderungen gilt aber „App starten + ansehen". `ui-verify` = strukturiertes Sehen
> (`data-verify`), kein Pixel-Urteil. Lösung schrittweise, ohne offenes Shell (Builder bleibt shell-frei).

- [x] **Slice 1 — Screenshot-Primitiv** `scripts/ui-shot.mjs` + `npm run shot`: gebaute App headless starten
  (Playwright `_electron`) → PNGs der Kern-Tabs nach `.ui-shots/`. Exit 0 nur bei ≥1 PNG. Live bewiesen
  (Orchestrator hat `selfsteer.png` gelesen). [[lessons/visuelle-selbstverifikation-screenshot]]
- [x] **Slice 2+4 — On-Demand-Vorschau in der Review-Queue**: „📸 Vorschau"-Knopf pro awaiting-review-Eintrag
  → `scripts/ui-preview.mjs` baut den Branch-Stand (Worktree `.preview-wt/`) + schießt via `ui-shot --app` →
  Bilder inline. Bewusst on-demand statt in-loop (kein Autonomie-Eingriff). IPC-Lock + Button-Sperre gegen
  parallele Läufe (gemeinsamer Worktree-Pfad). [[lessons/visuelle-selbstverifikation-screenshot]]
- [x] **Slice 3 — Vision-Reviewer-Runde**: `ui-vision-review.mjs` legt den Screenshot via Agent-SDK `query()`
  (Bild-Content-Block) Opus vor → advisory `VISUAL-VERDICT`. „🔍 Vision-Urteil"-Knopf in der Review-Queue
  (`selfsteerPreview(run, vision)`). Tools hart per Allowlist gesperrt (`tools:[]`+`settingSources:[]`).
  Advisory, menschliches Veto bleibt. [[lessons/visuelle-selbstverifikation-screenshot]]

---

## 🎯 MEILENSTEIN: Dashboard-Chat = vollwertige Claude-Code-Oberfläche (Stand 2026-06-27: KERN GEBAUT)

> **✅ Umgesetzt 2026-06-27** (Commits `3475313`·`5f816d0`·`177b1c2`·`3720777`, verify 671 / test:ui **47**):
> **Skills per kuratierter OPT-IN-Allowlist im Chat** (Werkzeuge-Ansicht, Standard aus, kein `'all'`;
> Skill-Tool prompt-frei, Aktionen bleiben permission-gated; `disableSkillShellExecution` best-effort;
> ohne Skills byte-gleiches Verhalten — per Test fixiert) → [[decisions/chat-skills-scoping]].
> Dazu drei Quick-Wins aus echter Nutzung: **Debatten-Export** (📋 Cross-Check als Markdown-Bericht),
> **Bash-Session-Allowlist** („<exe> immer erlauben", nur einfache Befehle ohne Shell-Metazeichen →
> [[lessons/bash-session-allowlist-metazeichen]]), **measure `run_probe`** (menschlich konfigurierter
> Analyse-Befehl für Chat + Debatten — Datenprojekte messbar statt geschätzt).
> **Offen:** Live-Gate Skill-Aufruf (Login nötig) · getippte `/command`-Expansion live prüfen ·
> `settingSources`-Feinscoping + `supportedCommands()`-UI (Composer-Hinweis) als Folge-Schritte.

### Ursprüngliche Meilenstein-Notiz (2026-06-24)
> **Der ursprüngliche End-Plan** ([[decisions/cockpit-daily-driver]] · [[decisions/phase4-cockpit-reife-universelles-gehirn]] · [[decisions/self-steering-gui-endstate]]): die GUI so vollwertig machen, dass der User (der **orchestriert**, kaum hand-codet) fast alles über sie fährt und VSCode für *agentisches* Arbeiten nicht mehr braucht. Schlussstein = dem Dashboard-Chat die Projekt-Skills/Commands geben.

**Feasibility VERIFIZIERT (2026-06-24)** am `@anthropic-ai/claude-agent-sdk` (`sdk.d.ts`): `settingSources?: SettingSource[]` (lädt `.claude/`), **`skills?: string[] | 'all'`** („single place to turn skills on", Namen = SKILL.md-Name/Ordner), `supportedCommands()`. → Der GUI-Chat KANN Skills/Slash-Commands bekommen. Aktuell NICHT verdrahtet (deshalb ignoriert er „/dream").

**Warum Meilenstein, nicht Feature (Sub-Schritte):**
1. `settingSources` (Projekt) in `runQuery` einhängen — zieht ABER auch Projekt-MCP-Server + Permissions + `.mcp.json` mit → **Security-Scoping-Entscheidung** (was lädt der Chat-Agent?).
2. **Kuratierte Skill-Allowlist** statt `'all'` (z. B. `gehirn`, `lesson`, `dream`, `gate`, `next`) — bewusst, kein offenes Tor.
3. **Permission-Flow** für den jetzt mächtigeren Chat-Agenten (er kann dann Vault schreiben/Gates fahren) — „Mensch=Judge, kein unbeaufsichtigtes Memory-Umschreiben" muss halten (`/dream` im Chat = plan→confirm).
4. **`/security-review`** + Gate + **harte Tests** (genau wie der User verlangt).

**Ehrliche Abgrenzung:** macht die GUI zum vollwertigen **Agent-Cockpit** (Claude treibt alles) — NICHT zum Hand-Coding-IDE (kein Datei-Baum-Editor/Debugger). Für den orchestrierenden Workflow des Users genau richtig.

**Trigger:** wenn der User die GUI zum **primären Cockpit** machen will (statt zwischen Terminal/VSCode und GUI zu wechseln). Nicht dringend (hier ist Claude Code voll verfügbar). → Eigener, frischer Anlauf.

**Verworfen (Stufe 1):** „🧠 /dream-Knopf" — LLM-Variante gegen die Memory-Doktrin (unbeaufsichtigtes Umschreiben), deterministische Variante kann die handgeschriebenen Index-Haken nicht regenerieren (→ schlechterer Index) + überlappt die Gesundheits-Anzeige. Kein guter Wert.
