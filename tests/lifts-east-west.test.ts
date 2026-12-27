import { rusutsu } from './hill'
import { RIDES, testLifts } from './lifts'

testLifts(rusutsu, RIDES, /^(?!No\.|Isola)/)
