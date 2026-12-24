import { describe, expect, it, vi } from 'vitest'

import { httpClient } from '#/infrastructure/http/http-client'
import {
  createSession,
  getCreateSessionErrorMessage,
} from '../api/create-session'

vi.mock('#/infrastructure/http/http-client', () => ({
  httpClient: { post: vi.fn() },
}))

const validSession = {
  sessionId: 'Ab12Cd',
  createdAt: '2026-10-02T12:00:00.000Z',
  expiresAt: '2026-10-03T12:00:00.000Z',
}

describe('createSession', () => {
  it('posts to the sessions endpoint and validates the response', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ data: validSession })

    await expect(createSession()).resolves.toEqual(validSession)
    expect(httpClient.post).toHaveBeenCalledWith('/api/sessions')
  })

  it('rejects malformed backend responses', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({
      data: { ...validSession, sessionId: 'invalid' },
    })

    await expect(createSession()).rejects.toThrow()
  })
})

describe('getCreateSessionErrorMessage', () => {
  it('returns a connection message when the server cannot be reached', () => {
    expect(
      getCreateSessionErrorMessage({
        isAxiosError: true,
        message: 'Network Error',
        name: 'AxiosError',
        toJSON: () => ({}),
        config: {},
      }),
    ).toBe('Unable to reach the server. Check your connection and try again.')
  })
})
