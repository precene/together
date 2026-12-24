import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, LoaderCircle } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { ThemeToggle } from '#/components/ui/theme-toggle'
import { useCreateSessionStore } from '../store/create-session-store'

const steps = [
  ['01', 'Create', 'Start a new session instantly.'],
  ['02', 'Share', 'Send the link to anyone you want to invite.'],
  ['03', 'Write', 'Write and edit together in real-time.'],
] as const

export function CreateSessionPage() {
  const navigate = useNavigate()
  const status = useCreateSessionStore((state) => state.status)
  const error = useCreateSessionStore((state) => state.error)
  const startSession = useCreateSessionStore((state) => state.createSession)
  const reset = useCreateSessionStore((state) => state.reset)
  const isCreating = status === 'creating'

  useEffect(() => reset, [reset])

  async function handleCreateSession() {
    const session = await startSession()

    if (session) {
      await navigate({
        to: '/$sessionId',
        params: { sessionId: session.sessionId },
      })
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center bg-foreground font-mono text-xs font-bold text-background"
            >
              T/
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Together
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 sm:px-8 lg:px-12">
        <section className="grid flex-1 content-center gap-12 py-20 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-end lg:gap-10 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-20 xl:py-28">
          <div className="w-fit max-w-full justify-self-center lg:justify-self-auto">
            <p className="mb-6 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
              Anonymous · Real-time · Collaborative
            </p>
            <h1 className="max-w-4xl text-pretty text-6xl font-medium leading-[0.98] tracking-[-0.05em]">
              One link.
              <br />
              One Session.
              <br />
              Unlimited users.
            </h1>
          </div>

          <div className="w-full max-w-md justify-self-center lg:mb-2 lg:max-w-none lg:justify-self-auto lg:border-l-2 lg:border-foreground lg:pl-5">
            <p className="text-base leading-7 text-muted-foreground">
              Click the link below to start collaborating with others in
              real-time.
            </p>

            <Button
              className="mt-7 w-full justify-between rounded-none"
              disabled={isCreating}
              onClick={handleCreateSession}
              size="lg"
              type="button"
            >
              {isCreating ? (
                <>
                  Creating session
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-5 animate-spin"
                  />
                </>
              ) : (
                <>
                  Create a session
                  <ArrowUpRight aria-hidden="true" className="size-5" />
                </>
              )}
            </Button>

            {error ? (
              <p
                aria-live="polite"
                className="mt-4 border-l-2 border-destructive pl-3 text-sm text-destructive"
                role="alert"
              >
                {error}
              </p>
            ) : null}
          </div>
        </section>

        <section
          aria-label="How it works"
          className="grid border-t border-border sm:grid-cols-3"
        >
          {steps.map(([number, title, description]) => (
            <div
              className="grid grid-cols-[2rem_1fr] gap-x-3 border-b border-border py-6 sm:border-b-0 sm:border-r sm:px-6 sm:first:pl-0 sm:last:border-r-0 sm:last:pr-0"
              key={number}
            >
              <span className="font-mono text-xs text-muted-foreground">
                {number}
              </span>
              <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="mt-1 max-w-xs text-sm leading-6 text-muted-foreground">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </section>

        <footer className="flex flex-wrap justify-between gap-2 border-t border-border py-5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground">
          <span>Sessions expire after 24 hours</span>
          <span>No login required</span>
        </footer>
      </div>
    </main>
  )
}
