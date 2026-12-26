import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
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
      { property: 'og:type', content: 'website' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'stylesheet', href: styles },
      { rel: 'preload', href: pop, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
    ],
  }),
  shellComponent: Shell,
  notFoundComponent: () => (
    <p>
      There is nothing on this slope. <Link to="/">Go to the game</Link>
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
