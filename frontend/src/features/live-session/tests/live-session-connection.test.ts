import type {
  DocumentSyncResult,
  DocumentUpdateResult,
  JoinSessionResult,
} from '@code-share/contracts'
import * as Y from 'yjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createSocketClient } from '#/infrastructure/socket/socket-client'
import {
  LiveSessionConnection,
  normalizeBinaryUpdate,
  type LiveSessionConnectionCallbacks,
} from '../utils/live-session-connection'

vi.mock('#/infrastructure/socket/socket-client', () => ({
  createSocketClient: vi.fn(),
}))

vi.mock('../utils/client-id', () => ({
  getBrowserClientId: () => '123e4567-e89b-42d3-a456-426614174000',
}))

type Listener = (...args: never[]) => void

class FakeSocket {
  connected = false
  emissions: Array<{ event: string; args: unknown[] }> = []
  private listeners = new Map<string, Listener[]>()

  joinResult: JoinSessionResult = {
    ok: true,
    session: {
      sessionId: 'Ab12Cd',
      createdAt: '2026-10-02T12:00:00.000Z',
      expiresAt: '2026-10-03T12:00:00.000Z',
    },
    connectedUsers: 1,
  }

  syncResult: DocumentSyncResult = {
    ok: true,
    update: new Uint8Array([0, 0]),
  }

  updateResult: DocumentUpdateResult = { ok: true }

  on(event: string, listener: Listener) {
    const listeners = this.listeners.get(event) ?? []
    listeners.push(listener)
    this.listeners.set(event, listeners)
    return this
  }

  emit(event: string, ...args: unknown[]) {
    this.emissions.push({ event, args })
    const acknowledge = args.at(-1)

    if (typeof acknowledge === 'function') {
      if (event === 'session:join') {
        acknowledge(this.joinResult)
      } else if (event === 'document:sync') {
        acknowledge(this.syncResult)
      } else if (event === 'document:update') {
        acknowledge(this.updateResult)
      }
    }

    return this
  }

  connect() {
    this.connected = true
    queueMicrotask(() => this.trigger('connect'))
    return this
  }

  disconnect() {
    this.connected = false
    this.trigger('disconnect')
    return this
  }

  removeAllListeners() {
    this.listeners.clear()
    return this
  }

  trigger(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) {
      listener(...(args as never[]))
    }
  }

  emissionsFor(event: string) {
    return this.emissions.filter((emission) => emission.event === event)
  }
}

function createCallbacks(): LiveSessionConnectionCallbacks {
  return {
    onStatus: vi.fn(),
    onSession: vi.fn(),
    onConnectedUsers: vi.fn(),
    onText: vi.fn(),
  }
}

function yjsUpdateFor(text: string): ArrayBuffer {
  const document = new Y.Doc()
  document.getText('content').insert(0, text)
  return new Uint8Array(Y.encodeStateAsUpdate(document)).buffer
}

describe('normalizeBinaryUpdate', () => {
  it('converts browser ArrayBuffer payloads to Uint8Array values', () => {
    const payload = new Uint8Array([0, 1, 2, 255]).buffer

    expect(normalizeBinaryUpdate(payload)).toEqual(
      new Uint8Array([0, 1, 2, 255]),
    )
  })

  it('keeps Uint8Array payloads unchanged', () => {
    const payload = new Uint8Array([4, 8, 15, 16, 23, 42])

    expect(normalizeBinaryUpdate(payload)).toBe(payload)
  })
})

describe('LiveSessionConnection', () => {
  let socket: FakeSocket

  beforeEach(() => {
    socket = new FakeSocket()
    vi.mocked(createSocketClient).mockReturnValue(socket as never)
  })

  it('joins the session and applies the initial Yjs document', async () => {
    socket.syncResult = {
      ok: true,
      update: yjsUpdateFor('Hello from the server') as never,
    }
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)

    connection.connect()

    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )
    expect(socket.emissionsFor('session:join')[0]?.args[0]).toEqual({
      sessionId: 'Ab12Cd',
      clientId: '123e4567-e89b-42d3-a456-426614174000',
    })
    expect(socket.emissionsFor('document:sync')).toHaveLength(1)
    expect(callbacks.onSession).toHaveBeenCalledWith(
      socket.joinResult.ok ? socket.joinResult.session : null,
      1,
    )
    expect(callbacks.onText).toHaveBeenCalledWith('Hello from the server')

    connection.destroy()
  })

  it('publishes local Yjs changes after synchronization', async () => {
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)
    connection.connect()
    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )

    connection.replaceText('A local edit')

    await vi.waitFor(() =>
      expect(socket.emissionsFor('document:update')).toHaveLength(1),
    )
    const payload = socket.emissionsFor('document:update')[0]?.args[0] as {
      update: Uint8Array
    }
    expect(payload.update).toBeInstanceOf(Uint8Array)

    connection.destroy()
  })

  it('applies document updates received from another client', async () => {
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)
    connection.connect()
    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )

    socket.trigger('document:update', {
      update: yjsUpdateFor('Remote edit'),
    })

    expect(callbacks.onText).toHaveBeenLastCalledWith('Remote edit')
    expect(socket.emissionsFor('document:update')).toHaveLength(0)

    connection.destroy()
  })

  it('queues offline changes and flushes them after rejoining', async () => {
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)
    connection.connect()
    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )

    socket.connected = false
    socket.trigger('disconnect')
    connection.replaceText('Written offline')
    expect(socket.emissionsFor('document:update')).toHaveLength(0)

    socket.connected = true
    socket.trigger('connect')

    await vi.waitFor(() =>
      expect(socket.emissionsFor('document:update')).toHaveLength(1),
    )
    expect(callbacks.onStatus).toHaveBeenCalledWith('reconnecting')

    connection.destroy()
  })

  it('forwards connected-user counts and preserves an expired terminal state', async () => {
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)
    connection.connect()
    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )

    socket.trigger('session:connected-users', {
      sessionId: 'Ab12Cd',
      count: 3,
    })
    socket.trigger('session:expired', {
      sessionId: 'Ab12Cd',
      expiredAt: '2026-10-03T12:00:00.000Z',
    })

    expect(callbacks.onConnectedUsers).toHaveBeenCalledWith(3)
    expect(callbacks.onStatus).toHaveBeenLastCalledWith('expired')

    connection.destroy()
  })

  it.each([
    ['SESSION_NOT_FOUND', 'not-found'],
    ['INVALID_PAYLOAD', 'not-found'],
    ['SESSION_EXPIRED', 'expired'],
  ] as const)('maps %s join failures to %s', async (code, status) => {
    socket.joinResult = {
      ok: false,
      error: { code, message: 'Unable to join' },
    }
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)

    connection.connect()

    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenLastCalledWith(status),
    )
    connection.destroy()
  })

  it('resets local document state on reconnect after DOCUMENT_TOO_LARGE', async () => {
    socket.syncResult = {
      ok: true,
      update: yjsUpdateFor('Server text') as never,
    }
    const callbacks = createCallbacks()
    const connection = new LiveSessionConnection('Ab12Cd', callbacks)
    connection.connect()
    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenCalledWith('active'),
    )

    socket.updateResult = {
      ok: false,
      error: { code: 'DOCUMENT_TOO_LARGE', message: 'Too large' },
    }
    connection.replaceText('Way too large local edit')

    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenLastCalledWith('error', 'Too large'),
    )

    socket.updateResult = { ok: true }
    connection.reconnect()

    await vi.waitFor(() =>
      expect(callbacks.onStatus).toHaveBeenLastCalledWith('active'),
    )
    expect(callbacks.onText).toHaveBeenLastCalledWith('Server text')
    connection.destroy()
  })
})
