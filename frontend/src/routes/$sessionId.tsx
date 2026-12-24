import { createFileRoute } from '@tanstack/react-router'

import { LiveSessionPage } from '#/features/live-session/components/live-session-page'

export const Route = createFileRoute('/$sessionId')({
  component: SessionRoute,
  head: () => ({
    meta: [
      { title: 'Live Session | Together' },
      {
        name: 'description',
        content:
          'A private, temporary collaborative text and code session on Together.',
      },
      { name: 'robots', content: 'noindex, nofollow, noarchive' },
    ],
  }),
})

function SessionRoute() {
  const { sessionId } = Route.useParams()
  return <LiveSessionPage sessionId={sessionId} />
}
