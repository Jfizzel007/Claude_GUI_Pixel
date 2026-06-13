import { app, dialog, ipcMain } from 'electron'
import type { BrowserWindow } from 'electron'
import { IPC } from '../shared/agent'
import type { AgentEvent, ChooseFolderResult, SendResult } from '../shared/agent'
import { runQuery } from './agent'

// 1.1: genau eine aktive Query. `stopped` entkoppelt die UI-Reaktion von der (trägen)
// SDK-Abwicklung: nach Stop werden gepufferte Events verworfen und der Slot sofort freigegeben.
interface Session {
  abort: AbortController
  stopped: boolean
}

let current: Session | null = null

// 1.3: Arbeitsordner — Startwert ist der Home-Ordner des Benutzers.
let currentCwd = app.getPath('home')

export function registerAgentIpc(window: BrowserWindow): void {
  const sendEvent = (event: AgentEvent): void => {
    if (!window.isDestroyed()) window.webContents.send(IPC.agentEvent, event)
  }

  ipcMain.handle(IPC.agentSend, async (_event, prompt: unknown): Promise<SendResult> => {
    if (typeof prompt !== 'string' || prompt.trim() === '') {
      return { status: 'error', error: 'Leerer Prompt.' }
    }
    if (current) {
      return { status: 'busy' }
    }
    const session: Session = { abort: new AbortController(), stopped: false }
    current = session

    let result: SendResult = { status: 'done' }
    const onEvent = (event: AgentEvent): void => {
      // Nach Stop nichts mehr an die UI weiterleiten -> der Abbruch wirkt sofort, auch wenn der
      // SDK-Subprozess noch ein paar gepufferte Tokens nachliefert.
      if (session.stopped) return
      if (event.kind === 'error') result = { status: 'error', error: event.message }
      sendEvent(event)
    }

    try {
      await runQuery(prompt, { onEvent, abortController: session.abort, cwd: currentCwd })
    } finally {
      // Slot nur freigeben, wenn ihn nicht bereits Stop/eine neue Query übernommen hat.
      if (current === session) current = null
    }
    return session.stopped ? { status: 'aborted' } : result
  })

  ipcMain.handle(IPC.agentStop, (): boolean => {
    if (!current) return false
    const session = current
    session.stopped = true
    session.abort.abort()
    current = null // Slot sofort frei -> direktes Neu-Senden möglich (alte Query läuft stumm aus).
    // UI sofort einfrieren: ein einziges aborted melden; weitere SDK-Events sind ab jetzt verworfen.
    sendEvent({ kind: 'aborted' })
    return true
  })

  // 1.3: Ordner-Handlers.
  ipcMain.handle(IPC.folderGet, (): string => currentCwd)

  ipcMain.handle(IPC.folderChoose, async (): Promise<ChooseFolderResult> => {
    // Wechsel während laufender Query verweigern (Backend-Sicherheitsnetz).
    if (current !== null) {
      return { status: 'busy', cwd: currentCwd }
    }
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory'],
      defaultPath: currentCwd
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { status: 'canceled', cwd: currentCwd }
    }
    currentCwd = result.filePaths[0]
    return { status: 'changed', cwd: currentCwd }
  })
}
