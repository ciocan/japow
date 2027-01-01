import { createFileRoute } from '@tanstack/react-router'
import { Updates } from '../components/updates'

const TITLE = 'Japow updates',
  SUMMARY =
    'What’s new in Japow, from carving and tricks to lifts and real resorts. Read the latest changes and look up past season scores.'

export const Route = createFileRoute('/updates')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/updates' },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/updates' }],
  }),
  component: Updates,
})
