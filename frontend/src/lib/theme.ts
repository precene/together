export type Theme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'together.theme'
const listeners = new Set<() => void>()

let activeTheme: Theme = 'light'
let initialized = false
let systemThemeQuery: MediaQueryList | null = null

function getStoredTheme(): Theme | null {
  try {
    const storedTheme = localStorage.getItem(THEME_STORAGE_KEY)
    return storedTheme === 'light' || storedTheme === 'dark'
      ? storedTheme
      : null
  } catch {
    return null
  }
}

function getSystemTheme(): Theme {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function applyTheme(theme: Theme, notify = true) {
  activeTheme = theme
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme

  if (notify) {
    listeners.forEach((listener) => listener())
  }
}

function handleSystemThemeChange(event: MediaQueryListEvent) {
  if (!getStoredTheme()) {
    applyTheme(event.matches ? 'dark' : 'light')
  }
}

export function initializeTheme() {
  if (initialized) {
    return
  }

  systemThemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null
  applyTheme(getStoredTheme() ?? getSystemTheme(), false)
  systemThemeQuery?.addEventListener('change', handleSystemThemeChange)
  initialized = true
}

export function getTheme(): Theme {
  initializeTheme()
  return activeTheme
}

export function subscribeTheme(listener: () => void) {
  initializeTheme()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function toggleTheme(): Theme {
  initializeTheme()
  const nextTheme: Theme = activeTheme === 'dark' ? 'light' : 'dark'

  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
  } catch {
    // The selected theme still applies for this page when storage is unavailable.
  }

  applyTheme(nextTheme)
  return nextTheme
}
