import type { SessionDetails } from '@code-share/contracts'
import { create } from 'zustand'

import {
  LiveSessionConnection,
  type LiveSessionConnectionStatus,
} from '../utils/live-session-connection'

type LiveSessionState = {
  status: LiveSessionConnectionStatus
  session: SessionDetails | null
  connectedUsers: number
  text: string
  error: string | null
  connection: LiveSessionConnection | null
  connect: (sessionId: string) => void
  reconnect: () => void
  updateText: (text: string) => void
  disconnect: () => void
}

const initialState = {
  status: 'connecting' as const,
  session: null,
  connectedUsers: 0,
  text: '',
  error: null,
}

export const useLiveSessionStore = create<LiveSessionState>((set, get) => ({
  ...initialState,
  connection: null,
  connect: (sessionId) => {
    get().connection?.destroy()
    set({ ...initialState, connection: null })

    const connection = new LiveSessionConnection(sessionId, {
      onStatus: (status, error = '') => set({ status, error: error || null }),
      onSession: (session, connectedUsers) => set({ session, connectedUsers }),
      onConnectedUsers: (connectedUsers) => set({ connectedUsers }),
      onText: (text) => set({ text }),
    })

    set({ connection })
    connection.connect()
  },
  reconnect: () => get().connection?.reconnect(),
  updateText: (text) => get().connection?.replaceText(text),
  disconnect: () => {
    get().connection?.destroy()
    set({ ...initialState, connection: null })
  },
}))
