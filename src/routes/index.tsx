import { createFileRoute } from '@tanstack/react-router'
import { Japow } from '../components/japow'
import { ABOUT, AUTHOR, CARD, PUBLISHED, START_GAME } from '../site'

const TITLE = 'Japow, a free snowboarding game in your browser'

/** What the game is, for search engines and assistants. The page itself is a picture and a few buttons. */
const GAME = {
  '@context': 'https://schema.org',
  '@type': ['VideoGame', 'WebApplication'],
  name: 'Japow',
  url: 'https://japow.run/',
  description: ABOUT,
  image: CARD,
  author: { '@type': 'Person', name: AUTHOR },
  datePublished: PUBLISHED,
  genre: ['Snowboarding', 'Arcade'],
  playMode: 'https://schema.org/SinglePlayer',
  gamePlatform: 'Web browser',
  applicationCategory: 'GameApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Needs JavaScript and WebGL2',
  inLanguage: 'en',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  license: 'https://www.gnu.org/licenses/agpl-3.0.html',
  sameAs: 'https://github.com/ciocan/japow',
}

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: TITLE },
      { property: 'og:title', content: TITLE },
      { property: 'og:url', content: 'https://japow.run/' },
      { 'script:ld+json': GAME },
    ],
    links: [{ rel: 'canonical', href: 'https://japow.run/' }],
    scripts: START_GAME,
  }),
  component: Japow,
})
