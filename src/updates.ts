import powder from './assets/season-2.webp?url'

interface Update {
  id: string
  day: string
  title: string
  text: string
  picture?: { src: string; alt: string }
  changes?: [string, string][]
  season?: number
}

// Newest first. Keep each id so a shared link still finds the same update.
export const UPDATES: Update[] = [
  {
    id: 'season-2',
    day: '2027-01-01',
    title: 'Season 2',
    season: 2,
    picture: { src: powder, alt: 'A rider in a yellow jacket cuts a deep turn through fresh powder.' },
    text: 'Carving, braking and landing all feel different this season. The leaderboards and your personal bests start fresh. Your Season 1 best stays in the browser you used.',
    changes: [
      [
        'Japanese-style carving',
        'The rider draws the knees up to change edges, then reaches low into the next turn. Let the board come flat before you jump.',
      ],
      [
        'A stronger brake',
        'Pull your left thumb down past a tail press or hold B. The board turns across the slope and pushes a fan of snow downhill.',
      ],
      [
        'More ways to ride',
        'Press the nose or tail and lean into a butter. For a Japan grab, swipe up on the right while airborne, or hold Shift and press Up. The controls work on every mountain.',
      ],
      [
        'Practice your line',
        'Start on the full mountain, a side bank or a rail. Try a twin or a powder board and set your stance. Pause and open Dev mode to see the frame rate.',
      ],
      [
        'A seat on the lift',
        'Glide slowly into the queue. The rider frees the back boot, pushes to the line and sits as the chair arrives. At the top, slide clear before strapping in.',
      ],
      [
        'Deep snow',
        'Watch the wind carry spray across your tracks. The sun breaks through the trees and the shadows follow the folds in the rider’s looser jacket.',
      ],
    ],
  },
  {
    id: 'scores-and-visits',
    day: '2026-12-31',
    title: 'Scores and visits',
    text: 'The leaderboard checks your browser in the background before accepting a run. You can turn off “Count my visits” on the About page and still post a score.',
  },
  {
    id: 'ride-together',
    day: '2026-12-28',
    title: 'Ride together',
    text: 'You can see other riders at Rusutsu and Grand Hirafu. Look for their jackets on the slope and their matching dots on the small map.',
  },
  {
    id: 'real-resorts',
    day: '2026-12-27',
    title: 'Two real mountains',
    text: 'Pick a place to start at Rusutsu or Grand Hirafu. Explore the pistes, take a lift back up and choose another way down. There’s no score at a resort.',
  },
  {
    id: 'season-1',
    day: '2026-12-26',
    title: 'Season 1',
    season: 1,
    text: 'Japow opened with a daily mountain and a goal of reaching the great gate at 1,200 m. Link clean carves and find the birds to build your score. Make the top 10 to leave a nickname.',
  },
]
