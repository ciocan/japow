import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import wasm from '../engine/japow.wasm?url'
import pop from '../fonts/mochiy-pop-one.woff2?url'
import styles from '../styles.css?url'

const ABOUT =
  'A snowboarding game about holding an edge. Lean harder to ride faster, ease off before the board lets go, and take the brave line for birds. One fall ends the run.'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { title: 'Japow' },
      { name: 'description', content: ABOUT },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
      },
      { name: 'theme-color', content: '#9cc3ea' },
      { property: 'og:title', content: 'Japow' },
      { property: 'og:description', content: ABOUT },
      { property: 'og:url', content: 'https://japow.run/' },
      { property: 'og:type', content: 'website' },
    ],
    links: [
      { rel: 'canonical', href: 'https://japow.run/' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'stylesheet', href: styles },
      { rel: 'preload', href: pop, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
    ],
    // Start on the game while the scripts are still loading. Safari does not reuse a preload link for this.
    scripts: [{ children: `japowModule = fetch(${JSON.stringify(wasm)})` }],
  }),
  shellComponent: Shell,
  notFoundComponent: () => (
    <p>
      There is nothing on this slope. <a href="/">Go to the game</a>
    </p>
  ),
})

function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
