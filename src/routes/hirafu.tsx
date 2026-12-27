import { createFileRoute } from '@tanstack/react-router'
import { Japow } from '../components/japow'
import wasm from '../engine/japow.wasm?url'
import { HIRAFU } from '../resorts'

const TITLE = 'Ride Grand Hirafu in Japow',
  SUMMARY =
    'The slopes of Grand Hirafu in Niseko in your browser, with its 22 runs and 9 lifts. Start from any place on the map.'

export const Route = createFileRoute('/hirafu')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/hirafu' },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/hirafu' }],
    scripts: [{ children: `japowModule = fetch(${JSON.stringify(wasm)})` }],
  }),
  component: () => <Japow real={HIRAFU} />,
})
