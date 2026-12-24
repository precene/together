import type { CreateSessionResponse } from '@code-share/contracts'
import { create } from 'zustand'

import {
  createSession,
  getCreateSessionErrorMessage,
} from '../api/create-session'

type CreateSessionStatus = 'idle' | 'creating' | 'error'

type CreateSessionState = {
  status: CreateSessionStatus
  error: string | null
  createSession: () => Promise<CreateSessionResponse | null>
  reset: () => void
}

export const useCreateSessionStore = create<CreateSessionState>((set) => ({
  status: 'idle',
  error: null,
  createSession: async () => {
    set({ status: 'creating', error: null })

    try {
      const session = await createSession()
      set({ status: 'idle', error: null })
      return session
    } catch (error) {
      set({
        status: 'error',
        error: getCreateSessionErrorMessage(error),
      })
      return null
    }
  },
  reset: () => set({ status: 'idle', error: null }),
}))
