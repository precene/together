import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createSession } from '../api/create-session'
import { useCreateSessionStore } from '../store/create-session-store'

vi.mock('../api/create-session', () => ({
  createSession: vi.fn(),
  getCreateSessionErrorMessage: () => 'Unable to create session.',
}))

const session = {
  sessionId: 'Ab12Cd',
  createdAt: '2026-10-02T12:00:00.000Z',
  expiresAt: '2026-10-03T12:00:00.000Z',
}

describe('create-session store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useCreateSessionStore.getState().reset()
  })

  it('returns the backend-created session and clears the loading state', async () => {
    vi.mocked(createSession).mockResolvedValue(session)

    const result = await useCreateSessionStore.getState().createSession()

    expect(result).toEqual(session)
    expect(useCreateSessionStore.getState()).toMatchObject({
      status: 'idle',
      error: null,
    })
  })

  it('exposes a user-friendly error when creation fails', async () => {
    vi.mocked(createSession).mockRejectedValue(new Error('network failure'))

    const result = await useCreateSessionStore.getState().createSession()

    expect(result).toBeNull()
    expect(useCreateSessionStore.getState()).toMatchObject({
      status: 'error',
      error: 'Unable to create session.',
    })
  })
})
