// The real resorts, as the pages tell about them. The numbers are what each resort says about itself, see docs/resorts.

import hirafu from './assets/hirafu.webp?url'
import rusutsu from './assets/rusutsu.webp?url'

export interface Place {
  name: string
  map: string // the name of its file in public/resorts
  sum: string // what there is to ride, in a few words
  where: string
  about: string
  facts: [name: string, number: string][]
  picture: string
  shows: string // what the picture shows, for whoever cannot see it
  to: '/rusutsu' | '/hirafu' | null // null until its map is made
}

export const RUSUTSU: Place = {
  name: 'Rusutsu',
  map: 'rusutsu',
  sum: '3 mountains, 37 runs, 18 lifts',
  where: 'Hokkaido, Japan',
  about:
    'Three mountains, with the hotels at the foot of one and a gondola that crosses the road to the other two. The slopes come from laser survey heights, and the trees stand where the forest is. All the lifts run, and take about as long as the real ones. Ride up, or start from any place on the map.',
  facts: [
    ['Mountains', '3'],
    ['Runs', '37'],
    ['Lifts', '18'],
    ['Top', '994 m'],
  ],
  picture: rusutsu,
  shows: 'A snowboarder in the game carves beside the red cabins of a gondola, with the valley far below',
  to: '/rusutsu',
}

export const HIRAFU: Place = {
  name: 'Grand Hirafu',
  map: 'hirafu',
  sum: '22 runs, 9 lifts',
  where: 'Niseko, Hokkaido, Japan',
  about:
    'The largest of the four resorts that share Mount Niseko Annupuri, from the town of Hirafu up to the bare slopes near the summit. Mount Yotei stands across the valley the whole way down. The lifts are the ones of winter 2026-27, with the new Ace No.3 Quad. Ride up, or start from any place on the map.',
  facts: [
    ['Runs', '22'],
    ['Lifts', '9'],
    ['Drop', '940 m'],
    ['Top', '1,200 m'],
  ],
  picture: hirafu,
  shows: 'A snowboarder in the game turns in deep snow high above the runs of Grand Hirafu, with Mount Yotei behind',
  to: '/hirafu',
}

export const PLACES = [RUSUTSU, HIRAFU]
