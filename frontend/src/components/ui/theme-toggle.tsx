import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

import { getTheme, subscribeTheme, toggleTheme } from '#/lib/theme'
import { Button } from './button'

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getTheme)
  const isDark = theme === 'dark'
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <Button
      aria-label={label}
      className="size-9 rounded-none px-0"
      onClick={toggleTheme}
      size="sm"
      title={label}
      type="button"
      variant="outline"
    >
      {isDark ? (
        <Sun aria-hidden="true" className="size-4" />
      ) : (
        <Moon aria-hidden="true" className="size-4" />
      )}
    </Button>
  )
}
