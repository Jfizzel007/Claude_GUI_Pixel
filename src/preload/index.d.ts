import type { ExposedApi } from '../shared/agent'

declare global {
  interface Window {
    api: ExposedApi
  }
}
