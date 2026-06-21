import { annotateDiff } from './diffmodel'

/** Unified-Diff-Renderer (G5.1) — färbt `+`/`-`/`@@`/Datei-Header + Zeilennummern-Gutter (alt|neu).
 *  Klassifizierung + Nummerierung kommen aus `annotateDiff` (rein/getestet). Dependency-frei. */
export function DiffView({ diff }: { diff: string }): JSX.Element {
  if (!diff.trim()) return <div className="diff diff--empty">Keine Änderungen.</div>
  const rows = annotateDiff(diff)
  return (
    <pre className="diff">
      {rows.map((r, i) => (
        <div key={i} className={r.cls}>
          <span className="diff__ln" aria-hidden="true">
            {r.oldNo}
          </span>
          <span className="diff__ln" aria-hidden="true">
            {r.newNo}
          </span>
          <span className="diff__txt">{r.text || ' '}</span>
        </div>
      ))}
    </pre>
  )
}
