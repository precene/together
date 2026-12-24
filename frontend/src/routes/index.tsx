import { createFileRoute } from '@tanstack/react-router'

import { CreateSessionPage } from '#/features/create-session/components/create-session-page'

const title = 'Together | Real-Time Text & Code Sharing'
const description =
  'Create a temporary, anonymous session and collaborate on live text and code in real time through a private, shareable link.'

export const Route = createFileRoute('/')({
  component: CreateSessionPage,
  head: () => ({
    links: [{ rel: 'canonical', href: '/' }],
    meta: [
      { title },
      { name: 'description', content: description },
      {
        name: 'keywords',
        content:
          'collaborative text editor, live code sharing, real-time collaboration, anonymous editor, shared text and code editor',
      },
      { name: 'author', content: 'Precene Technologies' },
      { name: 'robots', content: 'index, follow' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Together' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      {
        'script:ld+json': {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Together',
          description,
          applicationCategory: 'ProductivityApplication',
          operatingSystem: 'Any',
          isAccessibleForFree: true,
          author: {
            '@type': 'Organization',
            name: 'Precene Technologies',
            url: 'https://precene.com',
          },
        },
      },
    ],
  }),
})
