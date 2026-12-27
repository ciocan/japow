import { createFileRoute } from '@tanstack/react-router'
import { Resorts } from '../components/resorts'

const TITLE = 'Real resorts in Japow',
  SUMMARY = 'Ride the real slopes, forests and lifts of Rusutsu in your browser. Grand Hirafu in Niseko is coming soon.'

export const Route = createFileRoute('/resorts')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/resorts' },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/resorts' }],
  }),
  component: Resorts,
})
