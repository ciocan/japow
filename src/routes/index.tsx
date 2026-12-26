import { createFileRoute } from '@tanstack/react-router'
import { Japow } from '../components/japow'
import wasm from '../engine/japow.wasm?url'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [{ property: 'og:url', content: 'https://japow.run/' }],
    links: [{ rel: 'canonical', href: 'https://japow.run/' }],
    // Start on the game while the scripts are still loading. Safari does not reuse a preload link for this.
    scripts: [{ children: `japowModule = fetch(${JSON.stringify(wasm)})` }],
  }),
  component: Japow,
})
