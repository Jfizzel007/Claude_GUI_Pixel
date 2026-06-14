#!/usr/bin/env python3
"""search_brain — Memory-Store-Abruf über den vault/ (Index zuerst, dann gezielt grep).

Liest vault/index.md (Einstieg) + gruppiert Fundstellen je Seite, optional area-gefiltert.
Stdlib-only, plattformneutral (Windows jetzt, CachyOS später).

Nutzung:
  python .claude/skills/gehirn/scripts/search_brain.py "<begriff(e)>" [--area engine] [--vault <pfad>]
"""
import argparse
import os
import re
import sys

AREAS = {"ui", "engine", "art", "training", "infra", "general"}


def repo_vault_default() -> str:
    # scripts/ -> gehirn -> skills -> .claude -> <repo>
    here = os.path.abspath(__file__)
    repo = os.path.abspath(os.path.join(here, "..", "..", "..", "..", ".."))
    cand = os.path.join(repo, "vault")
    if os.path.isdir(cand):
        return cand
    cwd_vault = os.path.join(os.getcwd(), "vault")
    return cwd_vault


def frontmatter_area(text: str) -> str | None:
    if not text.startswith("---"):
        return None
    end = text.find("\n---", 3)
    if end == -1:
        return None
    block = text[3:end]
    m = re.search(r"(?m)^area:\s*(.+)$", block)
    return m.group(1).strip().strip("'\"") if m else None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("query", help="Suchbegriff(e), durch Leerzeichen getrennt (ODER-verknüpft)")
    ap.add_argument("--area", choices=sorted(AREAS), help="auf eine area einschränken")
    ap.add_argument("--vault", default=repo_vault_default(), help="Pfad zum vault/")
    ap.add_argument("--max-files", type=int, default=15)
    args = ap.parse_args()

    vault = args.vault
    if not os.path.isdir(vault):
        print(f"vault nicht gefunden: {vault}", file=sys.stderr)
        return 1

    tokens = [t.lower() for t in args.query.split() if t.strip()]
    if not tokens:
        print("leere Anfrage", file=sys.stderr)
        return 1

    def line_hits(line: str) -> int:
        low = line.lower()
        return sum(1 for t in tokens if t in low)

    # 1) index.md zuerst
    index_path = os.path.join(vault, "index.md")
    print("=== index.md (Einstieg) ===")
    if os.path.isfile(index_path):
        shown = 0
        for ln in open(index_path, encoding="utf-8", errors="replace"):
            if line_hits(ln) and ln.strip():
                print("  " + ln.rstrip()[:160])
                shown += 1
        if shown == 0:
            print("  (kein Index-Treffer — trotzdem Seiten unten prüfen)")
    else:
        print("  (keine index.md)")

    # 2) Seiten durchsuchen
    results = []  # (score, rel, title_hit, [(lineno, snippet)])
    for root, _dirs, files in os.walk(vault):
        for fn in files:
            if not fn.endswith(".md"):
                continue
            path = os.path.join(root, fn)
            rel = os.path.relpath(path, vault).replace("\\", "/")
            if rel == "index.md":
                continue
            try:
                text = open(path, encoding="utf-8", errors="replace").read()
            except OSError:
                continue
            if args.area:
                area = frontmatter_area(text)
                if area is not None and area != args.area:
                    continue  # andere area raus; area-lose Kern-Seiten bleiben
            title_hit = 0
            hits = []
            for i, ln in enumerate(text.splitlines(), 1):
                h = line_hits(ln)
                if not h:
                    continue
                if ln.startswith("# "):
                    title_hit = 1
                hits.append((h, i, ln.strip()))
            if not hits:
                continue
            score = sum(h for h, _, _ in hits) + title_hit * 5
            top = sorted(hits, key=lambda x: -x[0])[:4]
            results.append((score, rel, [(i, s[:120]) for _, i, s in top]))

    results.sort(key=lambda r: -r[0])
    print(f"\n=== Seiten-Treffer (Top {args.max_files}, sortiert) ===")
    if not results:
        print("  keine Treffer.")
    for score, rel, lines in results[: args.max_files]:
        print(f"\n[{score}] {rel}")
        for i, snip in lines:
            print(f"   L{i}: {snip}")
    if len(results) > args.max_files:
        print(f"\n… {len(results) - args.max_files} weitere Seiten (Anfrage verschärfen/--area nutzen).")
    print("\n→ Öffne nur die 1–3 relevantesten Seiten mit Read. Wikilinks [[…]] = nächste Hops.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
