// What a nickname on the leaderboard may be. The page checks it to help the player, and the server to be sure.

export const NAME_MIN = 2,
  NAME_MAX = 12

/** Refused anywhere in a name, in English and Romanian. */
const NEVER = new RegExp(
  'fuck|shit|cunt|nigg|fagg|bitch|whore|slut|penis|vagina|hitler|nazi|porn|jizz|wank|twat|retard|' +
    // Not "muiere", which is a woman, and not "future".
    'muie(?!r)|pizd|futu(?!r)|coaie|labagi|poponar|bulangi|gaoz|gaoaz|sugipul',
)
/** Refused as a word of its own, because good words have them inside. */
const ALONE = new Set(
  (
    'ass arse cock dick tits cum fag rape rapist kkk anal anus sex nig coon spic kike ' +
    'pula pule pulii pulica pulamea plm fut fute futai curva curvo cur curu cacat tarfa tarfe sloboz jidan'
  ).split(' '),
)

const DIGITS: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '!': 'i' }

function rude(name: string) {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  // A digit can stand for a letter, or only follow a word.
  return [plain.replace(/[0134578!]/g, (c) => DIGITS[c]), plain].some((text) => {
    const words = text.split(/[^\p{L}]+/u),
      joined = words.join('')
    return NEVER.test(joined) || [...words, joined].some((word) => ALONE.has(word))
  })
}

/** The name as it will be shown, or what is wrong with it. */
export function nickname(typed: string): { name: string; wrong?: undefined } | { name?: undefined; wrong: string } {
  const name = typed.normalize('NFKC').replace(/\s+/g, ' ').trim(),
    length = Array.from(name).length
  if (length < NAME_MIN) return { wrong: `At least ${NAME_MIN} letters` }
  if (length > NAME_MAX) return { wrong: `At most ${NAME_MAX} letters` }
  if (!/^[\p{L}\p{M}\p{N} ._!-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name) || /\p{M}{3}/u.test(name))
    return { wrong: 'Letters and numbers only' }
  if (rude(name)) return { wrong: 'Pick another name' }
  return { name }
}
