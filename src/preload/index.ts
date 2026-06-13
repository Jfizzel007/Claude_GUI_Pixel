import { contextBridge } from 'electron'

// Minimale, sichere Bridge Haupt<->Renderer. Wird in Meilenstein 1 (IPC) ausgebaut.
// Der Renderer hat keinen direkten Node-Zugriff (contextIsolation: true).
const api = {}

contextBridge.exposeInMainWorld('api', api)
