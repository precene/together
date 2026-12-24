import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { DateTime } from 'luxon'
import {
  Check,
  Copy,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
  Users,
} from 'lucide-react'

import { Button, buttonVariants } from '#/components/ui/button'
import { ThemeToggle } from '#/components/ui/theme-toggle'
import { cn } from '#/lib/utils'
import type { LiveSessionConnectionStatus } from '../utils/live-session-connection'
import { PlainTextEditor } from './plain-text-editor'
import { useLiveSessionStore } from '../store/live-session-store'

const EXPIRATION_REFRESH_MS = 60_000

function formatRemainingExpiration(
  expiresAt: string,
  now: DateTime = DateTime.now(),
): string {
  const expirationTime = DateTime.fromISO(expiresAt)

  if (!expirationTime.isValid) {
    return 'Expires in 24 hour(s)'
  }

  const remainingMinutes = expirationTime.diff(now, 'minutes').minutes

  if (remainingMinutes <= 0) {
    return 'Expiring soon'
  }

  if (remainingMinutes < 60) {
    const minutes = Math.max(1, Math.ceil(remainingMinutes))
    return `Expires in ${minutes} minute(s)`
  }

  const hours = Math.ceil(remainingMinutes / 60)
  return `Expires in ${hours} hour(s)`
}

function getStatusIndicator(status: LiveSessionConnectionStatus) {
  switch (status) {
    case 'active':
      return {
        ariaLabel: 'Session is live',
        dotClass: 'bg-success',
        label: 'Live',
      }
    case 'connecting':
      return {
        ariaLabel: 'Connecting to session',
        dotClass: 'bg-warning',
        label: 'Connecting',
      }
    case 'error':
      return {
        ariaLabel: 'Session disconnected',
        dotClass: 'bg-destructive',
        label: 'Disconnected',
      }
    default:
      return {
        ariaLabel: 'Session is reconnecting',
        dotClass: 'bg-warning',
        label: 'Reconnecting',
      }
  }
}

type LiveSessionPageProps = {
  sessionId: string
}

export function LiveSessionPage({ sessionId }: LiveSessionPageProps) {
  const status = useLiveSessionStore((state) => state.status)
  const session = useLiveSessionStore((state) => state.session)
  const connectedUsers = useLiveSessionStore((state) => state.connectedUsers)
  const text = useLiveSessionStore((state) => state.text)
  const error = useLiveSessionStore((state) => state.error)
  const connect = useLiveSessionStore((state) => state.connect)
  const reconnect = useLiveSessionStore((state) => state.reconnect)
  const updateText = useLiveSessionStore((state) => state.updateText)
  const disconnect = useLiveSessionStore((state) => state.disconnect)
  const [copied, setCopied] = useState(false)
  const [, setNowTick] = useState(0)
  const copiedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    connect(sessionId)
    return disconnect
  }, [connect, disconnect, sessionId])

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!session) {
      return
    }

    const intervalId = window.setInterval(
      () => setNowTick((tick) => tick + 1),
      EXPIRATION_REFRESH_MS,
    )

    return () => window.clearInterval(intervalId)
  }, [session])

  async function copyShareLink() {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = null
    }

    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null
        setCopied(false)
      }, 2_000)
    } catch {
      setCopied(false)
    }
  }

  if (status === 'not-found') {
    return (
      <SessionMessage
        description="Check the link and try again, or create a new session."
        title="This session doesn’t exist"
      />
    )
  }

  if (status === 'expired') {
    return (
      <SessionMessage
        description="Sessions are available for 24 hours. Create a new one to keep collaborating."
        title="This session has expired"
      />
    )
  }

  if (status === 'error' && !session) {
    return (
      <SessionMessage
        action={
          <Button className="rounded-none" onClick={reconnect} type="button">
            <RefreshCw aria-hidden="true" className="size-4" />
            Try again
          </Button>
        }
        description={error ?? 'The session could not be loaded.'}
        title="Unable to connect"
      />
    )
  }

  const isConnecting = status === 'connecting' && !session
  const isReconnecting = status === 'reconnecting'
  const canEdit = status === 'active' || status === 'reconnecting'
  const statusIndicator = getStatusIndicator(status)
  const expirationLabel = session
    ? formatRemainingExpiration(session.expiresAt)
    : null

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-border bg-background">
        <div className="flex h-16 w-full items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <Link className="mr-auto flex shrink-0 items-center gap-3" to="/">
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center bg-foreground font-mono text-xs font-bold text-background"
            >
              T/
            </span>
            <span className="hidden text-sm font-semibold tracking-tight sm:inline">
              Together
            </span>
          </Link>

          {expirationLabel ? (
            <span className="hidden whitespace-nowrap font-mono text-xs uppercase tracking-[0.08em] text-muted-foreground md:inline">
              {expirationLabel}
            </span>
          ) : null}

          <div
            aria-label={statusIndicator.ariaLabel}
            className="flex items-center gap-2 border-l border-border pl-3 text-xs font-medium text-muted-foreground sm:text-sm"
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                statusIndicator.dotClass,
              )}
            />
            <span className="hidden sm:inline">{statusIndicator.label}</span>
          </div>

          <div
            aria-label={`${connectedUsers} connected users`}
            className="flex items-center gap-1.5 border-l border-border pl-3 text-xs text-muted-foreground sm:text-sm"
          >
            <Users aria-hidden="true" className="size-4" />
            <span>{connectedUsers}</span>
          </div>

          <Button
            aria-label={copied ? 'Link copied' : 'Copy session link'}
            className="rounded-none"
            onClick={copyShareLink}
            size="sm"
            type="button"
            variant="outline"
          >
            {copied ? (
              <Check aria-hidden="true" className="size-4 text-success" />
            ) : (
              <Copy aria-hidden="true" className="size-4" />
            )}
            <span className="hidden sm:inline">
              {copied ? 'Copied' : 'Share'}
            </span>
          </Button>

          <ThemeToggle />
        </div>
      </header>

      <section className="relative flex min-h-0 flex-1 overflow-hidden">
        {isReconnecting ? (
          <div
            aria-live="polite"
            className="absolute inset-x-3 top-3 z-20 flex items-center gap-2 border border-warning/30 bg-warning/95 px-3 py-2 text-sm text-warning-foreground"
          >
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Connection interrupted. Your changes will sync when you’re back
            online.
          </div>
        ) : null}

        {status === 'error' && session ? (
          <div
            className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-center gap-3 border border-destructive/30 bg-background/95 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            <TriangleAlert aria-hidden="true" className="size-4" />
            <span className="mr-auto">
              {error ?? 'An unexpected error occurred.'}
            </span>
            <Button
              className="rounded-none"
              onClick={reconnect}
              size="sm"
              type="button"
              variant="outline"
            >
              Try again
            </Button>
          </div>
        ) : null}

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {isConnecting ? (
            <div className="absolute inset-0 z-10 grid place-items-center bg-background">
              <div className="text-center">
                <LoaderCircle
                  aria-hidden="true"
                  className="mx-auto size-7 animate-spin text-primary"
                />
                <p className="mt-3 text-sm font-medium">Joining session…</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Syncing the latest text
                </p>
              </div>
            </div>
          ) : null}

          <PlainTextEditor
            disabled={!canEdit}
            onChange={updateText}
            value={text}
          />
        </div>
      </section>
    </main>
  )
}

type SessionMessageProps = {
  title: string
  description: string
  action?: React.ReactNode
}

function SessionMessage({ title, description, action }: SessionMessageProps) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6">
      <div className="w-full max-w-lg border-t-2 border-foreground pt-6">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
          Session status
        </p>
        <h1 className="mt-5 text-4xl font-medium leading-tight tracking-[-0.04em]">
          {title}
        </h1>
        <p className="mt-4 max-w-md leading-7 text-muted-foreground">
          {description}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {action}
          <Link
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'rounded-none',
            )}
            to="/"
          >
            Create new session
          </Link>
        </div>
      </div>
    </main>
  )
}
