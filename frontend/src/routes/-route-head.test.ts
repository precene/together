import { describe, expect, it } from 'vitest'

import { Route as IndexRoute } from './index'
import { Route as SessionRoute } from './$sessionId'

describe('route metadata', () => {
  it('exposes indexable landing-page metadata', async () => {
    const head = await IndexRoute.options.head?.({} as never)

    expect(head?.meta).toContainEqual({
      name: 'robots',
      content: 'index, follow',
    })
    expect(head?.meta).toContainEqual({
      property: 'og:type',
      content: 'website',
    })
    expect(head?.links).toContainEqual({ rel: 'canonical', href: '/' })
  })

  it('prevents private session routes from being indexed', async () => {
    const head = await SessionRoute.options.head?.({} as never)

    expect(head?.meta).toContainEqual({
      name: 'robots',
      content: 'noindex, nofollow, noarchive',
    })
  })
})
