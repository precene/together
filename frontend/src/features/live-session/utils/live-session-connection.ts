import type {
  DocumentSyncResult,
  DocumentUpdateResult,
  JoinSessionResult,
  SessionDetails,
} from '@code-share/contracts'
import * as Y from 'yjs'

import {
  createSocketClient,
  type AppSocket,
} from '#/infrastructure/socket/socket-client'
import { getBrowserClientId } from './client-id'

export type LiveSessionConnectionStatus =
  'connecting' | 'active' | 'reconnecting' | 'expired' | 'not-found' | 'error'

export type LiveSessionConnectionCallbacks = {
  onStatus: (status: LiveSessionConnectionStatus, error?: string) => void
  onSession: (session: SessionDetails, connectedUsers: number) => void
  onConnectedUsers: (count: number) => void
  onText: (text: string) => void
}

const REMOTE_UPDATE = Symbol('remote-update')
const ACKNOWLEDGEMENT_TIMEOUT_MS = 10_000
const PENDING_FLUSH_RETRY_MS = 2_000

export function normalizeBinaryUpdate(
  update: Uint8Array | ArrayBuffer,
): Uint8Array {
  return update instanceof Uint8Array ? update : new Uint8Array(update)
}

function acknowledgement<T>(emit: (resolve: (value: T) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(
      () => reject(new Error('The server did not respond in time.')),
      ACKNOWLEDGEMENT_TIMEOUT_MS,
    )

    emit((value) => {
      window.clearTimeout(timeoutId)
      resolve(value)
    })
  })
}

export class LiveSessionConnection {
  private readonly socket: AppSocket
  private document = new Y.Doc()
  private text = this.document.getText('content')
  private readonly pendingUpdates: Uint8Array[] = []
  private isReady = false
  private wasActive = false
  private isTerminal = false
  private destroyed = false
  private isFlushingPendingUpdates = false
  private needsDocumentReset = false
  private pendingFlushTimerId: number | null = null
  private connectionAttempt = 0

  constructor(
    private readonly sessionId: string,
    private readonly callbacks: LiveSessionConnectionCallbacks,
  ) {
    this.socket = createSocketClient()
    this.registerDocumentHandlers()
    this.registerSocketHandlers()
  }

  connect() {
    this.isTerminal = false
    this.callbacks.onStatus(this.wasActive ? 'reconnecting' : 'connecting')
    this.socket.connect()
  }

  reconnect() {
    this.isReady = false
    this.clearPendingFlushTimer()

    if (this.needsDocumentReset) {
      this.resetDocument()
      this.needsDocumentReset = false
    }

    this.socket.disconnect()
    this.connect()
  }

  replaceText(nextValue: string) {
    if (nextValue === this.text.toString()) {
      return
    }

    const currentValue = this.text.toString()
    let prefixLength = 0

    while (
      prefixLength < currentValue.length &&
      prefixLength < nextValue.length &&
      currentValue[prefixLength] === nextValue[prefixLength]
    ) {
      prefixLength += 1
    }

    let suffixLength = 0

    while (
      suffixLength < currentValue.length - prefixLength &&
      suffixLength < nextValue.length - prefixLength &&
      currentValue[currentValue.length - 1 - suffixLength] ===
        nextValue[nextValue.length - 1 - suffixLength]
    ) {
      suffixLength += 1
    }

    const deleteLength = currentValue.length - prefixLength - suffixLength
    const insertedText = nextValue.slice(
      prefixLength,
      nextValue.length - suffixLength,
    )

    this.document.transact(() => {
      if (deleteLength > 0) {
        this.text.delete(prefixLength, deleteLength)
      }

      if (insertedText) {
        this.text.insert(prefixLength, insertedText)
      }
    })
  }

  destroy() {
    this.destroyed = true
    this.connectionAttempt += 1
    this.clearPendingFlushTimer()
    this.socket.removeAllListeners()
    this.socket.disconnect()
    this.document.destroy()
  }

  private resetDocument() {
    this.pendingUpdates.length = 0
    this.document.destroy()
    this.document = new Y.Doc()
    this.text = this.document.getText('content')
    this.registerDocumentHandlers()
  }

  private clearPendingFlushTimer() {
    if (this.pendingFlushTimerId !== null) {
      window.clearTimeout(this.pendingFlushTimerId)
      this.pendingFlushTimerId = null
    }
  }

  private schedulePendingFlushRetry() {
    if (
      this.destroyed ||
      this.pendingFlushTimerId !== null ||
      this.pendingUpdates.length === 0
    ) {
      return
    }

    this.pendingFlushTimerId = window.setTimeout(() => {
      this.pendingFlushTimerId = null
      if (this.isReady && this.socket.connected) {
        void this.flushPendingUpdates()
      }
    }, PENDING_FLUSH_RETRY_MS)
  }

  private registerDocumentHandlers() {
    this.document.on('update', (update: Uint8Array, origin: unknown) => {
      this.callbacks.onText(this.text.toString())

      if (origin === REMOTE_UPDATE) {
        return
      }

      if (this.isReady && this.socket.connected) {
        if (this.pendingUpdates.length > 0 || this.isFlushingPendingUpdates) {
          this.pendingUpdates.push(update)
          void this.flushPendingUpdates()
        } else {
          void this.sendUpdate(update)
        }
      } else {
        this.pendingUpdates.push(update)
      }
    })
  }

  private registerSocketHandlers() {
    this.socket.on('connect', () => {
      void this.joinAndSynchronize()
    })

    this.socket.on('disconnect', () => {
      this.isReady = false

      if (!this.destroyed && !this.isTerminal) {
        this.callbacks.onStatus(this.wasActive ? 'reconnecting' : 'connecting')
      }
    })

    this.socket.on('connect_error', () => {
      if (!this.destroyed) {
        this.callbacks.onStatus(
          this.wasActive ? 'reconnecting' : 'error',
          'Unable to connect to the session server.',
        )
      }
    })

    this.socket.on('session:connected-users', (payload) => {
      if (payload.sessionId === this.sessionId) {
        this.callbacks.onConnectedUsers(payload.count)
      }
    })

    this.socket.on('session:expired', (payload) => {
      if (payload.sessionId === this.sessionId) {
        this.isReady = false
        this.isTerminal = true
        this.callbacks.onStatus('expired')
        this.socket.disconnect()
      }
    })

    this.socket.on('document:update', ({ update }) => {
      Y.applyUpdate(
        this.document,
        normalizeBinaryUpdate(update as Uint8Array | ArrayBuffer),
        REMOTE_UPDATE,
      )
    })
  }

  private async joinAndSynchronize() {
    const attempt = ++this.connectionAttempt
    this.isReady = false
    this.callbacks.onStatus(this.wasActive ? 'reconnecting' : 'connecting')

    try {
      const joinResult = await acknowledgement<JoinSessionResult>((resolve) => {
        this.socket.emit(
          'session:join',
          { sessionId: this.sessionId, clientId: getBrowserClientId() },
          resolve,
        )
      })

      if (!this.isCurrentAttempt(attempt)) {
        return
      }

      if (!joinResult.ok) {
        this.handleJoinFailure(joinResult.error.code, joinResult.error.message)
        return
      }

      this.callbacks.onSession(joinResult.session, joinResult.connectedUsers)

      const syncResult = await acknowledgement<DocumentSyncResult>(
        (resolve) => {
          this.socket.emit(
            'document:sync',
            { stateVector: new Uint8Array(Y.encodeStateVector(this.document)) },
            resolve,
          )
        },
      )

      if (!this.isCurrentAttempt(attempt)) {
        return
      }

      if (!syncResult.ok) {
        this.handleDocumentFailure(
          syncResult.error.code,
          syncResult.error.message,
        )
        return
      }

      Y.applyUpdate(
        this.document,
        normalizeBinaryUpdate(syncResult.update as Uint8Array | ArrayBuffer),
        REMOTE_UPDATE,
      )
      this.isReady = true
      this.wasActive = true
      this.callbacks.onStatus('active')
      await this.flushPendingUpdates()
    } catch {
      if (this.isCurrentAttempt(attempt)) {
        this.callbacks.onStatus(
          this.wasActive ? 'reconnecting' : 'error',
          'The session server did not respond. Please try again.',
        )
      }
    }
  }

  private async flushPendingUpdates() {
    if (this.isFlushingPendingUpdates) {
      return
    }

    this.isFlushingPendingUpdates = true
    this.clearPendingFlushTimer()

    try {
      while (
        this.pendingUpdates.length > 0 &&
        this.isReady &&
        this.socket.connected &&
        !this.destroyed
      ) {
        const update = Y.mergeUpdates(this.pendingUpdates.splice(0))
        const sent = await this.sendUpdate(update)

        if (!sent) {
          break
        }
      }
    } finally {
      this.isFlushingPendingUpdates = false
    }
  }

  private async sendUpdate(update: Uint8Array): Promise<boolean> {
    try {
      const result = await acknowledgement<DocumentUpdateResult>((resolve) => {
        this.socket.emit(
          'document:update',
          { update: new Uint8Array(update) },
          resolve,
        )
      })

      if (this.destroyed) {
        return false
      }

      if (!result.ok) {
        this.handleDocumentFailure(result.error.code, result.error.message)
        return false
      }

      return true
    } catch {
      if (this.destroyed) {
        return false
      }

      this.pendingUpdates.unshift(update)

      if (!this.socket.connected) {
        this.callbacks.onStatus('reconnecting')
      } else {
        this.schedulePendingFlushRetry()
      }

      return false
    }
  }

  private handleJoinFailure(code: string, message: string) {
    this.isTerminal = true
    this.socket.disconnect()

    if (code === 'SESSION_EXPIRED') {
      this.callbacks.onStatus('expired')
      return
    }

    if (code === 'SESSION_NOT_FOUND' || code === 'INVALID_PAYLOAD') {
      this.callbacks.onStatus('not-found')
      return
    }

    this.callbacks.onStatus('error', message)
  }

  private handleDocumentFailure(code: string, message: string) {
    if (code === 'SESSION_EXPIRED') {
      this.isReady = false
      this.isTerminal = true
      this.callbacks.onStatus('expired')
      this.socket.disconnect()
      return
    }

    if (code === 'DOCUMENT_TOO_LARGE' || code === 'INVALID_DOCUMENT_UPDATE') {
      this.isReady = false
      this.needsDocumentReset = true
      this.pendingUpdates.length = 0
      this.clearPendingFlushTimer()
    }

    this.callbacks.onStatus('error', message)
  }

  private isCurrentAttempt(attempt: number) {
    return !this.destroyed && attempt === this.connectionAttempt
  }
}
