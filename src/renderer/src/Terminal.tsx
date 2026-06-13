import { useEffect, useRef } from 'react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'

/**
 * Eingebettetes echtes Terminal (xterm.js im Renderer ↔ node-pty im Hauptprozess via IPC).
 * Beim Mount wird ein pty gestartet, beim Unmount sauber beendet (erst pty-kill, dann term.dispose).
 * Läuft unabhängig vom Claude-Stream — beide stören sich nicht (Gate-Probe 1.5).
 */
export function TerminalPanel(): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, monospace'
    })
    const fitAddon = new FitAddon()
    term.loadAddon(fitAddon)
    term.open(container)

    const safeFit = (): void => {
      try {
        fitAddon.fit()
      } catch {
        // fit() wirft bei 0-Größe (Container noch ohne Layout) — der ResizeObserver holt es nach.
      }
    }
    safeFit()

    // pty mit der aktuellen Terminalgröße starten; Größe wird via ResizeObserver nachgeführt.
    void window.api.terminal.start(term.cols, term.rows)
    term.focus() // Tastatur-Fokus sofort aufs Terminal, damit Eingabe direkt ankommt

    const offData = window.api.terminal.onData((data) => term.write(data)) // pty -> Anzeige
    const inputDisposable = term.onData((data) => window.api.terminal.input(data)) // Eingabe -> pty

    const resizeObserver = new ResizeObserver(() => {
      safeFit()
      window.api.terminal.resize(term.cols, term.rows)
    })
    resizeObserver.observe(container)

    return () => {
      resizeObserver.disconnect()
      offData()
      inputDisposable.dispose()
      void window.api.terminal.kill() // erst den pty beenden ...
      term.dispose() // ... dann das xterm-Objekt (sonst schreibt onData auf ein disposed Terminal)
    }
  }, [])

  return <div className="terminal" ref={containerRef} />
}
