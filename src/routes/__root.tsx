import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { menu, shortcut } from '../engine/menu'
import pop from '../fonts/mochiy-pop-one.woff2?url'
import { ABOUT, AUTHOR, CARD, PUBLISHED } from '../site'
import styles from '../styles.css?url'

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
      { property: 'og:site_name', content: 'Japow' },
      { property: 'og:image', content: CARD },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      {
        property: 'og:image:alt',
        content: 'A snowboarder laid out in a powder carve, with white birds and a red torii gate ahead',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'author', content: AUTHOR },
      // LinkedIn does not say which of these it reads.
      { property: 'article:published_time', content: PUBLISHED },
      { name: 'publish_date', property: 'og:publish_date', content: PUBLISHED },
      // The name under the icon on a phone's home screen. The titles are too long for it.
      { name: 'apple-mobile-web-app-title', content: 'Japow' },
      // From that icon the game fills the screen. On an iPhone it goes under the clock too.
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/icon-180.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'stylesheet', href: styles },
      // In dev, reloading the head preloads the font a second time after the title already uses it.
      ...(import.meta.env.PROD
        ? [{ rel: 'preload', href: pop, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' as const }]
        : []),
    ],
  }),
  shellComponent: Shell,
  notFoundComponent: () => (
    <p>
      There is nothing on this slope.{' '}
      <Link to="/" {...shortcut('Escape')}>
        Go to the game
      </Link>
    </p>
  ),
})

function Shell({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.addEventListener('keydown', menu)
    return () => document.removeEventListener('keydown', menu)
  }, [])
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
