import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC } from '../shared/agent'
import type { AgentEvent, ChooseFolderResult, ExposedApi, SendResult } from '../shared/agent'

// Sichere Bridge Haupt<->Renderer. Der Renderer bekommt KEINEN direkten ipcRenderer-/Node-Zugriff
// (contextIsolation: true) — nur diese schmale, getypte Oberfläche.
const api: ExposedApi = {
  agent: {
    send: (prompt: string): Promise<SendResult> => ipcRenderer.invoke(IPC.agentSend, prompt),
    stop: (): Promise<boolean> => ipcRenderer.invoke(IPC.agentStop),
    onEvent: (callback: (event: AgentEvent) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: AgentEvent): void => callback(payload)
      ipcRenderer.on(IPC.agentEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.agentEvent, listener)
      }
    }
  },
  folder: {
    get: (): Promise<string> => ipcRenderer.invoke(IPC.folderGet),
    choose: (): Promise<ChooseFolderResult> => ipcRenderer.invoke(IPC.folderChoose)
  }
}

contextBridge.exposeInMainWorld('api', api)
