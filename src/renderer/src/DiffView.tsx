/** Unified-Diff-Renderer (G5.1) — färbt `+`/`-`/`@@`/Datei-Header. Dependency-frei. */
export function DiffView({ diff }: { diff: string }): JSX.Element {
  if (!diff.trim()) return <div className="diff diff--empty">Keine Änderungen.</div>
  const lines = diff.split('\n')
  return (
    <pre className="diff">
      {lines.map((ln, i) => {
        let cls = 'diff__ctx'
        if (
          ln.startsWith('diff ') ||
          ln.startsWith('index ') ||
          ln.startsWith('+++') ||
          ln.startsWith('---') ||
          ln.startsWith('new file') ||
          ln.startsWith('deleted file') ||
          ln.startsWith('rename ')
        ) {
          cls = 'diff__file'
        } else if (ln.startsWith('@@')) {
          cls = 'diff__hunk'
        } else if (ln.startsWith('+')) {
          cls = 'diff__add'
        } else if (ln.startsWith('-')) {
          cls = 'diff__del'
        }
        return (
          <div key={i} className={cls}>
            {ln || ' '}
          </div>
        )
      })}
    </pre>
  )
}
