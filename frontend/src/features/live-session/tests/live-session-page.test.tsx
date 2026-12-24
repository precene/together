import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { DateTime } from 'luxon'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useLiveSessionStore } from '../store/live-session-store'
import { LiveSessionPage } from '../components/live-session-page'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    className,
    to,
  }: {
    children: ReactNode
    className?: string
    to: string
  }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
}))

const session = {
  sessionId: 'Ab12Cd',
  createdAt: DateTime.now().minus({ hours: 22 }).toISO(),
  expiresAt: DateTime.now().plus({ hours: 2 }).toISO(),
}

const actions = {
  connect: vi.fn(),
  reconnect: vi.fn(),
  updateText: vi.fn(),
  disconnect: vi.fn(),
}

describe('LiveSessionPage', () => {
  beforeEach(() => {
    Object.values(actions).forEach((action) => action.mockReset())
    useLiveSessionStore.setState({
      status: 'active',
      session,
      connectedUsers: 2,
      text: 'Shared text',
      error: null,
      connection: null,
      ...actions,
    })
  })

  it('connects, renders session state, and sends editor changes', () => {
    const { unmount } = render(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(actions.connect).toHaveBeenCalledWith('Ab12Cd')
    expect(screen.getByText('Live')).toBeVisible()
    expect(screen.getByLabelText('2 connected users')).toHaveTextContent('2')
    expect(screen.getByText('Expires in 2 hour(s)')).toBeVisible()
    expect(
      screen.getByRole('button', { name: /switch to (dark|light) theme/i }),
    ).toBeVisible()
    expect(screen.queryByText('Ab12Cd')).not.toBeInTheDocument()
    expect(screen.queryByText('Plain text')).not.toBeInTheDocument()

    const editor = screen.getByRole('textbox', { name: 'Shared text editor' })
    const editorRoot = editor.closest('.cm-editor')
    const editorView = editorRoot
      ? EditorView.findFromDOM(editorRoot as HTMLElement)
      : null

    expect(editor).toHaveTextContent('Shared text')
    expect(document.querySelector('.cm-lineNumbers')).toBeInTheDocument()
    expect(editorView).not.toBeNull()

    editorView?.dispatch({
      changes: {
        from: 0,
        to: editorView.state.doc.length,
        insert: 'Updated text',
      },
    })
    expect(actions.updateText).toHaveBeenCalledWith('Updated text')

    unmount()
    expect(actions.disconnect).toHaveBeenCalledOnce()
  })

  it('copies the shareable session URL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    window.history.replaceState({}, '', '/Ab12Cd')

    render(<LiveSessionPage sessionId="Ab12Cd" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy session link' }))

    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/Ab12Cd')
    expect(
      await screen.findByRole('button', { name: 'Link copied' }),
    ).toBeVisible()
  })

  it.each([
    ['expired', 'This session has expired'],
    ['not-found', 'This session doesn’t exist'],
  ] as const)('renders the %s terminal state', (status, heading) => {
    useLiveSessionStore.setState({ status, session: null })

    render(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(screen.getByRole('heading', { name: heading })).toBeVisible()
  })

  it('shows a reconnecting state while keeping the editor available', () => {
    useLiveSessionStore.setState({ status: 'reconnecting' })

    render(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(screen.getByText(/connection interrupted/i)).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'contenteditable',
      'true',
    )
  })

  it('shows a disabled editor while initially synchronizing', () => {
    useLiveSessionStore.setState({
      status: 'connecting',
      session: null,
      connectedUsers: 0,
      text: '',
    })

    render(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(screen.getByText('Joining session…')).toBeVisible()
    expect(screen.getByText('Connecting')).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'contenteditable',
      'false',
    )
  })

  it('does not echo remote text updates back through updateText', () => {
    const { rerender } = render(<LiveSessionPage sessionId="Ab12Cd" />)
    actions.updateText.mockClear()

    useLiveSessionStore.setState({ text: 'Remote synced text' })
    rerender(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(
      screen.getByRole('textbox', { name: 'Shared text editor' }),
    ).toHaveTextContent('Remote synced text')
    expect(actions.updateText).not.toHaveBeenCalled()
  })

  it('displays remaining minutes when less than one hour remains', () => {
    useLiveSessionStore.setState({
      session: {
        ...session,
        expiresAt: DateTime.now().plus({ minutes: 15 }).toISO(),
      },
    })

    render(<LiveSessionPage sessionId="Ab12Cd" />)

    expect(screen.getByText('Expires in 15 minute(s)')).toBeVisible()
  })

  it('shows an initial connection error with a retry action', () => {
    useLiveSessionStore.setState({
      status: 'error',
      session: null,
      error: 'Unable to connect to the session server.',
    })

    render(<LiveSessionPage sessionId="Ab12Cd" />)
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))

    expect(
      screen.getByText('Unable to connect to the session server.'),
    ).toBeVisible()
    expect(actions.reconnect).toHaveBeenCalledOnce()
  })
})
