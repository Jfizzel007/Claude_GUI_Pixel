import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC } from '../shared/agent'
import type {
  AgentEvent,
  ChooseFolderResult,
  ExposedApi,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  SendResult
} from '../shared/agent'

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
  },
  permission: {
    get: (): Promise<PermissionMode> => ipcRenderer.invoke(IPC.permissionGet),
    set: (mode: PermissionMode): Promise<void> => ipcRenderer.invoke(IPC.permissionSet, mode),
    onRequest: (callback: (request: PermissionRequest) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: PermissionRequest): void => callback(payload)
      ipcRenderer.on(IPC.permissionRequest, listener)
      return () => {
        ipcRenderer.removeListener(IPC.permissionRequest, listener)
      }
    },
    respond: (id: string, decision: PermissionDecision): void => {
      ipcRenderer.send(IPC.permissionRespond, id, decision)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
