import { createFileRoute } from '@tanstack/react-router'
import { About } from '../components/about'

const TITLE = 'About Japow',
  SUMMARY =
    'How to ride, how points work, the daily mountain, the leaderboard, and how the game is made. Japow is open source.'

export const Route = createFileRoute('/about')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      // The game stops you zooming in, since two thumbs would do it by accident. Reading should not.
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/about' },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/about' }],
  }),
  component: About,
})
