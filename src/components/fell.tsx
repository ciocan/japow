import { useState } from 'react'
import { answer, FALLS, type Fall } from '../engine/edge'
import { FALL } from '../engine/module'
import { BigButton } from './big-button'

const GUESSES = [
  { said: FALL.wash, text: 'Held a lean too long' },
  { said: FALL.edge, text: 'Swapped edges in a skid' },
  { said: FALL.hit, text: 'Hit something' },
  { said: 0, text: 'No idea' },
]

const skids = (saved: number, of: number) => (of ? `saved ${saved} of ${of} skid${of === 1 ? '' : 's'}` : 'no skids')

/** The end of a greybox run: how you fell, and the numbers the playtest is judged on. */
export function Fell({ fall, onAgain }: { fall: Fall; onAgain: () => void }) {
  const [asking, setAsking] = useState(fall.ask),
    [tally, setTally] = useState(fall.tally)
  const what = FALLS[fall.how] ?? { name: 'Fell', why: '' }
  const say = (said: number) => {
    setTally(answer(said))
    setAsking(false)
  }
  return (
    <section
      id="fell"
      className="panel animate-rise justify-end gap-1 text-center pb-[calc(var(--bottom)+5vh)] text-white short:pb-(--bottom)"
    >
      <h2 className="font-pop text-[clamp(34px,10vmin,56px)] leading-[1.1] font-normal ink-[.22em]">
        {asking ? 'What happened?' : what.name}
      </h2>
      {asking ? (
        <div className="mt-4 mb-6 grid w-[min(100%,320px)] gap-2.5">
          {GUESSES.map(({ said, text }) => (
            <button
              key={said}
              type="button"
              data-said={said}
              onClick={() => say(said)}
              className="focus-ring pointer-events-auto cursor-pointer touch-manipulation rounded-2xl bg-white px-4 py-3.5 text-[18px] font-black text-ai"
            >
              {text}
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="text-[19px] font-black text-yuzu ink-[5px]">{what.why}</p>
          <p className="font-pop text-[clamp(40px,13vmin,72px)] leading-[1.1] tabular-nums ink-[.18em]">
            {fall.kmh} km/h
          </p>
          <p className="mt-2 text-[17px] ink-[5px]">
            {fall.secs.toFixed(0)} seconds, {skids(fall.saves, fall.skids)}
          </p>
          <p id="tally" className="mt-3 mb-8 text-[14px] leading-[1.45] ink-[4px] short:mb-4">
            Last 10 runs: {skids(tally.saves, tally.skids)}, leaned deep {(tally.deep * 100).toFixed(0)}% of the time
            {tally.asked > 0 && `, named ${tally.right} of ${tally.asked} falls right`}
            <br />
            {tally.runs} {tally.runs === 1 ? 'run' : 'runs'}, {tally.minutes.toFixed(1)} minutes in all
          </p>
          <BigButton id="again" onClick={onAgain}>
            Ride again
          </BigButton>
        </>
      )}
    </section>
  )
}
