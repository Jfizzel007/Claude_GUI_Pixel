---
area: engine
tags: [electron, security, path-traversal, markdown-it, xss, wikilinks, renderer, shell-openexternal, will-navigate]
---

# Lesson: Dateien aus dem Renderer lesen + Markdown rendern — sicher (Vault-Viewer)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 4.1 (Gehirn-Tab, Obsidian-Vault-Viewer).
- **Gilt für (Rolle/Bereich):** engine — jede Funktion, die FS-Pfade vom Renderer entgegennimmt ODER
  fremdes HTML/Markdown rendert (z. B. spätere Diff-Ansicht).

## Path-Traversal-Schutz (Pflicht, sobald der Renderer einen Pfad liefert)
`resolveVaultPath(root, relPath)` — rein + unit-getestet:
1. `if (path.isAbsolute(relPath)) return null` — blockt `C:\…`, `/…`, UNC `\\server\share`.
2. `const resolved = path.resolve(root, relPath); const r = path.resolve(root)`.
3. `if (!(resolved === r || resolved.startsWith(r + path.sep))) return null` — **das `+ path.sep` ist
   entscheidend**: `startsWith(r)` allein ließe den Geschwister-Ordner `…/vault-secret` durch (root
   `…/vault`)! Mit `path.sep` (nicht nur `/`) vergleichen.
4. Endungs-Whitelist (`.md`). Datei-Lesen in try/catch (Null-Byte etc. → Node wirft → gefangen).
5. **Zweite Schranke:** der Main-Handler re-validiert immer, auch wenn der Renderer den Pfad nur aus
   einer von Main gelieferten Liste „auswählt".

## Electron: BrowserWindow NIE wegnavigieren lassen
Gerendertes Markdown enthält `<a href>`. **Zwei Netze** nötig (eins reicht nicht):
1. **Renderer:** ein `onClick` am Inhalts-Container, `e.target.closest('a')`, **immer
   `e.preventDefault()`**; intern (`wikilink:`) → navigieren, extern (`http(s)`) →
   `shell.openExternal` (Main prüft `http(s)` nochmal! nie `file:`/`javascript:`/`smb:`), Rest ignorieren.
2. **Main (Defense-in-Depth):** `webContents.on('will-navigate', (e, url) => { if (url !==
   webContents.getURL()) e.preventDefault() })` — fängt jeden Klick, der den Renderer-Handler umgeht;
   sonst lädt das Hauptfenster die Ziel-URL und ist weg (White-Screen, kein Zurück). Reine Reloads
   derselben URL (HMR/loadURL sind Main-initiiert, lösen `will-navigate` nicht aus) bleiben erlaubt.
   Zusätzlich `setWindowOpenHandler` → `openExternal` (gegen `window.open`/neue Fenster).

## Markdown sicher rendern
markdown-it mit `{ html: false }` → Roh-HTML (`<script>`, `<img onerror>`) wird escaped; das eingebaute
`validateLink` blockt `javascript:`/`vbscript:`/`file:`/`data:text/html`. `dangerouslySetInnerHTML` ist
damit für den EIGENEN Vault vertretbar. **Backlog:** `![](http://…)` lädt externe Bilder schon beim
Rendern (passiver IP-/Tracking-Leak) — bei fremden/geteilten Notizen via CSP `img-src` eindämmen.

## Wikilinks
Auflösung 3-stufig (erste Existenz gewinnt, case-insensitiv, `.md` optional): (1) relativ zum Ordner
der aktuellen Datei, (2) ab Vault-Wurzel, (3) Basename-Match. Deckt `[[index]]` / `[[lessons/x]]` /
`[[../concepts/y]]` ab. Nicht gefunden → Hinweis, kein Crash. **Beim Dekodieren der href IMMER
try/catch** (`decodeURIComponent` wirft bei kaputtem `%`-Encoding → Gate-Geist „Hinweis statt Crash").
Regex-`preprocessWikilinks` ersetzt `[[…]]` auch INNERHALB von Code-Spans (kosmetischer Nit in
Meta-Doku); sauber wäre ein markdown-it-Plugin statt Vorverarbeitung.

## Regel
- Renderer-gelieferte Pfade NUR über eine path-traversal-sichere Resolver-Funktion lesen (rein +
  getestet), Main re-validiert.
- Gerendertes Fremd-HTML: `preventDefault` auf alle Links + `will-navigate`-Netz + `html:false`.

Verknüpft: [[index]] · [[claude-config-katalog-lesen]] · [[permission-flow-canusetool]]
