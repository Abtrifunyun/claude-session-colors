export type SessionPattern = {
  kind: 'fade' | 'stripes'
  colors: string[]
  isMoving: boolean
}

export type SessionLook = {
  color: string | null
  pattern?: SessionPattern
  brightness?: number
  opacity?: number
  speed?: number
  fade?: { colors: string[]; isMoving: boolean }
}

declare module 'claude-code' {
  interface PluginState {
    'session-colors': { look: SessionLook }
  }
}
