import { mountain } from './hill'
import { testLifts } from './lifts'

testLifts(await mountain('hirafu'), [
  // From the speeds on their plates. Niseko United's map page gives 3, 6, 5, 6, 5, 5, 4 and 4 whole minutes, and nothing
  // for the new Ace No.3.
  ['Ace Family Quad', 165, 270],
  ['King Holiday Pair', 315, 370],
  ['Ace Gondola', 270, 360],
  ['King Gondola', 315, 390],
  ['King No.3 Six', 270, 345],
  ['Ace No.3 Quad', 180, 280],
  ['Ace No.4 Pair', 270, 330],
  ['Swinging Monkey', 210, 270],
  ['King No.4 Single', 210, 270],
])
