import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getBrowserClientId } from '../utils/client-id'

describe('getBrowserClientId', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('persists one anonymous UUID for the browser', () => {
    const firstClientId = getBrowserClientId()
    const secondClientId = getBrowserClientId()

    expect(firstClientId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
    expect(secondClientId).toBe(firstClientId)
    expect(localStorage.getItem('together.client-id')).toBe(firstClientId)
  })

  it('replaces an invalid stored identifier', () => {
    localStorage.setItem('together.client-id', 'not-a-uuid')

    expect(getBrowserClientId()).not.toBe('not-a-uuid')
  })

  it('memoizes a fallback UUID when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled')
    })

    const first = getBrowserClientId()
    const second = getBrowserClientId()

    expect(first).toBe(second)
  })
})
