import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useCreateSessionStore } from '../store/create-session-store'
import { CreateSessionPage } from '../components/create-session-page'

const routerMocks = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => routerMocks.navigate,
}))

const session = {
  sessionId: 'Ab12Cd',
  createdAt: '2026-10-02T12:00:00.000Z',
  expiresAt: '2026-10-03T12:00:00.000Z',
}

describe('CreateSessionPage', () => {
  beforeEach(() => {
    routerMocks.navigate.mockReset()
    useCreateSessionStore.setState({
      status: 'idle',
      error: null,
      createSession: vi.fn().mockResolvedValue(session),
      reset: vi.fn(),
    })
  })

  it('renders the landing page and navigates using the backend session ID', async () => {
    render(<CreateSessionPage />)

    expect(
      screen.getByRole('heading', {
        name: /one link.*one session.*unlimited users/i,
      }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /create a session/i }))

    await waitFor(() => {
      expect(routerMocks.navigate).toHaveBeenCalledWith({
        to: '/$sessionId',
        params: { sessionId: 'Ab12Cd' },
      })
    })
  })

  it('shows request errors accessibly', () => {
    useCreateSessionStore.setState({
      status: 'error',
      error: 'Unable to reach the server.',
    })

    render(<CreateSessionPage />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    )
  })

  it('disables duplicate creation while a request is pending', () => {
    useCreateSessionStore.setState({ status: 'creating', error: null })

    render(<CreateSessionPage />)

    expect(
      screen.getByRole('button', { name: /creating session/i }),
    ).toBeDisabled()
  })
})
