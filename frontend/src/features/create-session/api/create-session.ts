import {
  createSessionResponseSchema,
  type CreateSessionResponse,
} from '@code-share/contracts'
import axios from 'axios'

import { httpClient } from '#/infrastructure/http/http-client'

export async function createSession(): Promise<CreateSessionResponse> {
  const response = await httpClient.post<unknown>('/api/sessions')
  return createSessionResponseSchema.parse(response.data)
}

export function getCreateSessionErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return 'The server took too long to respond. Please try again.'
    }

    if (!error.response) {
      return 'Unable to reach the server. Check your connection and try again.'
    }

    if (error.response.status === 429) {
      return 'Too many sessions were requested. Please wait a moment and try again.'
    }
  }

  return 'We could not create a session. Please try again.'
}
