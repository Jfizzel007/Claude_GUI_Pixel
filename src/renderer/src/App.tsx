import { useEffect, useRef, useState } from 'react'
import './App.css'
import type { AgentEvent } from '../../shared/agent'

interface ChatMessage {
  role: 'user' | 'assistant'
  text: string
  state?: 'streaming' | 'done' | 'error' | 'aborted'
}

function App(): JSX.Element {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [running, setRunning] = useState(false)
  const transcriptRef = useRef<HTMLDivElement>(null)

  // Den einen Eventstrom abonnieren: Text-Chunks an die laufende Antwort anhängen,
  // Lifecycle-Events (done/error/aborted) finalisieren sie.
  useEffect(() => {
    const off = window.api.agent.onEvent((event: AgentEvent) => {
      if (event.kind === 'text') {
        setMessages((prev) => updateLastAssistant(prev, (m) => ({ ...m, text: m.text + event.text })))
      } else if (event.kind === 'error') {
        setRunning(false)
        setMessages((prev) =>
          updateLastAssistant(prev, (m) => ({ ...m, state: 'error', text: `${m.text}\n[Fehler: ${event.message}]` }))
        )
      } else if (event.kind === 'aborted') {
        setRunning(false)
        setMessages((prev) =>
          updateLastAssistant(prev, (m) => ({ ...m, state: 'aborted', text: `${m.text}\n[abgebrochen]` }))
        )
      } else if (event.kind === 'done') {
        setRunning(false)
        setMessages((prev) => updateLastAssistant(prev, (m) => ({ ...m, state: 'done' })))
      }
      // status-Events haben in 1.1 noch keine UI-Wirkung (Charaktere/Status: spätere Schritte).
    })
    return off
  }, [])

  // Autoscroll ans Ende.
  useEffect(() => {
    const el = transcriptRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  async function handleSend(): Promise<void> {
    const prompt = input.trim()
    if (!prompt || running) return
    setInput('')
    setRunning(true)
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: prompt },
      { role: 'assistant', text: '', state: 'streaming' }
    ])
    try {
      await window.api.agent.send(prompt)
    } finally {
      setRunning(false)
    }
  }

  async function handleStop(): Promise<void> {
    await window.api.agent.stop()
  }

  return (
    <div className="app">
      <header className="app__header">Claude GUI Pixel — Chat (Schritt 1.1)</header>
      <div className="transcript" ref={transcriptRef}>
        {messages.length === 0 && <p className="hint">Stelle Claude eine Frage…</p>}
        {messages.map((m, i) => (
          <div key={i} className={`msg msg--${m.role}`}>
            <span className="msg__role">{m.role === 'user' ? 'Du' : 'Claude'}</span>
            <pre className="msg__text">{m.text || (m.state === 'streaming' ? '…' : '')}</pre>
          </div>
        ))}
      </div>
      <div className="composer">
        <textarea
          className="composer__input"
          value={input}
          placeholder="Frage eingeben… (Enter sendet, Shift+Enter = neue Zeile)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void handleSend()
            }
          }}
        />
        {running ? (
          <button className="composer__btn composer__btn--stop" onClick={() => void handleStop()}>
            Stop
          </button>
        ) : (
          <button className="composer__btn" onClick={() => void handleSend()} disabled={!input.trim()}>
            Senden
          </button>
        )}
      </div>
    </div>
  )
}

/** Ersetzt die letzte Assistant-Nachricht via Updater (immutabel). */
function updateLastAssistant(
  messages: ChatMessage[],
  update: (message: ChatMessage) => ChatMessage
): ChatMessage[] {
  const next = messages.slice()
  for (let i = next.length - 1; i >= 0; i--) {
    const message = next[i]
    if (message.role === 'assistant') {
      next[i] = update(message)
      break
    }
  }
  return next
}

export default App
