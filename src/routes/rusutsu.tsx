import { createFileRoute } from '@tanstack/react-router'
import { Japow } from '../components/japow'
import wasm from '../engine/japow.wasm?url'
import { RUSUTSU } from '../resorts'

const TITLE = 'Ride Rusutsu in Japow',
  SUMMARY =
    'The three mountains of Rusutsu in your browser, with their 37 runs and 18 lifts. Start from any place on the map.'

export const Route = createFileRoute('/rusutsu')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/rusutsu' },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/rusutsu' }],
    scripts: [{ children: `japowModule = fetch(${JSON.stringify(wasm)})` }],
  }),
  component: () => <Japow real={RUSUTSU} />,
})
