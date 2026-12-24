import { afterEach, describe, expect, it, vi } from 'vitest'

function mockSystemTheme(matches: boolean) {
  const listeners: Array<(event: MediaQueryListEvent) => void> = []
  const query = {
    matches,
    addEventListener: (
      event: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => {
      if (event === 'change') {
        listeners.push(listener)
      }
    },
  }

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  )
  return listeners
}

describe('theme preferences', () => {
  afterEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('uses and follows the browser color-scheme preference by default', async () => {
    const systemListeners = mockSystemTheme(true)
    const { initializeTheme } = await import('./theme')

    initializeTheme()
    expect(document.documentElement).toHaveClass('dark')

    systemListeners[0]?.({ matches: false } as MediaQueryListEvent)
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('persists a manual theme selection and stops following system changes', async () => {
    const systemListeners = mockSystemTheme(false)
    const { initializeTheme, toggleTheme } = await import('./theme')

    initializeTheme()
    expect(toggleTheme()).toBe('dark')
    expect(localStorage.getItem('together.theme')).toBe('dark')
    expect(document.documentElement).toHaveClass('dark')

    systemListeners[0]?.({ matches: false } as MediaQueryListEvent)
    expect(document.documentElement).toHaveClass('dark')
  })
})
