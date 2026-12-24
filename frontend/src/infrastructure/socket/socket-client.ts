import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@code-share/contracts'
import { io, type Socket } from 'socket.io-client'

import { frontendConfig } from '#/config/env'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export function createSocketClient(): AppSocket {
  return io(frontendConfig.apiUrl, {
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5_000,
    transports: ['websocket', 'polling'],
  })
}
