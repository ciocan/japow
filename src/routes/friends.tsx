import { createFileRoute } from '@tanstack/react-router'
import { FriendsPage } from '../components/friends'
import style from '../components/friends.css?url'
import { START_GAME } from '../site'

const TITLE = 'Ride with friends in Japow',
  SUMMARY =
    'Follow the fox together at Rusutsu or Grand Hirafu. Up to six riders, the same turns and jumps, and a private scorecard.'

export const Route = createFileRoute('/friends')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: SUMMARY },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: SUMMARY },
      { property: 'og:url', content: 'https://japow.run/friends' },
    ],
    links: [
      { rel: 'stylesheet', href: style },
      { rel: 'canonical', href: 'https://japow.run/friends' },
    ],
    scripts: START_GAME,
  }),
  component: FriendsPage,
})
