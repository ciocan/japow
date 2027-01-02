import fox from './assets/fox-runs.webp?url'
import friends from './assets/ride-with-friends.webp?url'
import carve from './assets/season-2.webp?url'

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
    id: 'ride-with-friends',
    day: '2027-01-02',
    title: 'Ride with friends',
    picture: { src: friends, alt: 'Three riders in yellow, purple and mint jackets carve along the fox’s paw prints.' },
    text: 'Follow the fox with up to five friends. Watch each other carve and jump. The dots on the small map match your jackets.',
    changes: [
      [
        'Start together',
        'Pick one of 32 lines at Rusutsu or Grand Hirafu. Create a private group and share the link. Everyone presses Ready, then the host starts the run.',
      ],
      [
        'Share the turns',
        'Drop in a moment apart and ride the same five jumps. Each rider gets their own fox and birds. You can pass each other without knocking anyone over.',
      ],
      [
        'Highest score wins',
        'Carve on the prints and link tricks for points. Once the first rider finishes, the others have one minute to get down. Only finishers place.',
      ],
      [
        'Vote on the next run',
        'Choose Ride again to keep the turns and jumps or New line for a different ride. Group scores stay off the leaderboard and don’t change your personal bests.',
      ],
    ],
  },
  {
    id: 'fox-runs',
    day: '2027-01-02',
    title: 'Fox runs',
    picture: { src: fox, alt: 'An orange fox races down the snow just ahead of a rider.' },
    text: 'Follow the fox through the trees and carve along its paw prints. Drop in straight away or open Fox runs on a resort map. There are 17 lines at Rusutsu and 15 at Grand Hirafu.',
    changes: [
      [
        'Carve with the fox',
        'Aim for the prints halfway to the fox to carry speed through the turns. Carve a bend for 50 extra points. Change edges for 75 on the next bend, then 100 each.',
      ],
      [
        'Stay on the prints',
        'Carves and tricks count double while the paw is gold. Stay within 75 cm of the centre for three seconds to earn two extra points per metre.',
      ],
      [
        'One bird or two',
        'Stay on the prints for one bird or turn out for a pair. Each bird in the flock adds 2% to the points you earn.',
      ],
      [
        'Link tricks',
        'Two gold arrows mark each of the five rolls. Let the board come flat, then try a spin, flip and grab together. Link different tricks within eight seconds for up to ×3. A scoring carve restarts the clock.',
      ],
      [
        'Stay on your feet',
        'A fall costs 15% of your score or 500 points, whichever is more. Your score can’t go below zero. The chain breaks and half the flock flies ahead. You can catch those birds again.',
      ],
      [
        'Beat your ghost',
        'Choose Ride again to keep the same turns, birds and jumps. Race your best ride in blue or try the next line. A tick marks each line you’ve finished.',
      ],
      [
        'Daily fox run',
        'Everyone gets the same line, birds and jumps for the day. See the top ten on the leaderboard. Scores on other solo fox runs stay on this device.',
      ],
    ],
  },
  {
    id: 'season-2',
    day: '2027-01-01',
    title: 'Season 2',
    season: 2,
    picture: { src: carve, alt: 'A rider in yellow brushes the snow with one glove as the red board carves a turn.' },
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
    text: 'Pick a place to start at Rusutsu or Grand Hirafu. Explore the pistes, take a lift back up and choose another way down. A free ride has no score.',
  },
  {
    id: 'season-1',
    day: '2026-12-26',
    title: 'Season 1',
    season: 1,
    text: 'Japow opened with a daily mountain and a goal of reaching the great gate at 1,200 m. Link clean carves and find the birds to build your score. Make the top 10 to leave a nickname.',
  },
]
