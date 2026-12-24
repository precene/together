import { z } from 'zod'

const CLIENT_ID_KEY = 'together.client-id'
const clientIdSchema = z.uuid()

let fallbackClientId: string | null = null

export function getBrowserClientId(): string {
  try {
    const storedClientId = localStorage.getItem(CLIENT_ID_KEY)
    const parsedClientId = clientIdSchema.safeParse(storedClientId)

    if (parsedClientId.success) {
      return parsedClientId.data
    }

    const clientId = crypto.randomUUID()
    localStorage.setItem(CLIENT_ID_KEY, clientId)
    return clientId
  } catch {
    fallbackClientId ??= crypto.randomUUID()
    return fallbackClientId
  }
}
