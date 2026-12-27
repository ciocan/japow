// The real resorts, as the pages tell about them. The numbers are what each resort says about itself, see docs/resorts.

import niseko from './assets/niseko.webp?url'
import rusutsu from './assets/rusutsu.webp?url'

export interface Place {
  name: string
  where: string
  about: string
  facts: [name: string, number: string][]
  picture: string
  shows: string // what the picture shows, for whoever cannot see it
  to: '/rusutsu' | null // null until its map is made
}

export const RUSUTSU: Place = {
  name: 'Rusutsu',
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

const HIRAFU: Place = {
  name: 'Grand Hirafu',
  where: 'Niseko, Hokkaido, Japan',
  about:
    'One of the four resorts that share Mount Niseko Annupuri. Its runs drop 940 m to the town of Hirafu, with Mount Yotei across the valley. Its map will come from the same kind of survey as Rusutsu.',
  facts: [
    ['Mountains', '1'],
    ['Runs', '22'],
    ['Lifts', '9'],
    ['Top', '1,200 m'],
  ],
  picture: niseko,
  shows: 'Mount Niseko Annupuri drawn as lines of equal height',
  to: null,
}

export const PLACES = [RUSUTSU, HIRAFU]
