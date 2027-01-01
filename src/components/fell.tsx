import { useState, type ReactNode } from 'react'
import { shortcut } from '../engine/menu'
import { answer, type Fall, type Tally } from '../engine/edge'
import { RULES } from '../engine/mode'
import { FALL } from '../engine/module'
import { FALLS, reach } from '../engine/records'
import { BigButton } from './big-button'

const GUESSES = [
  { said: FALL.wash, text: 'Held a lean too long' },
  { said: FALL.edge, text: 'Swapped edges in a skid' },
  { said: FALL.hit, text: 'Hit something' },
  { said: 0, text: 'No idea' },
]

const skids = (saved: number, of: number) => (of ? `saved ${saved} of ${of} skid${of === 1 ? '' : 's'}` : 'no skids')
const percent = (share: number) => `${(share * 100).toFixed(0)}%`

/** The numbers the playtest is judged on. */
function Numbers({ of: t, course }: { of: Tally; course: boolean }) {
  return (
    <p id="tally" className="mt-3 mb-8 text-[14px] leading-[1.45] ink-[4px] short:mb-4">
      Last 10 runs: {skids(t.saves, t.skids)},{' '}
      {course
        ? `risky line in ${t.risky} of ${t.chunks} chunks, leaned deep ${percent(t.few)} of the time with under 5 birds and ${percent(t.many)} with more`
        : `leaned deep ${percent(t.deep)} of the time`}
      {t.asked > 0 && `, named ${t.right} of ${t.asked} falls right`}
      <br />
      {t.runs} {t.runs === 1 ? 'run' : 'runs'}, {t.minutes.toFixed(1)} minutes in all
    </p>
  )
}

const Big = ({ children }: { children: ReactNode }) => (
  <p className="font-pop text-[clamp(40px,13vmin,72px)] leading-[1.1] tabular-nums ink-[.18em]">{children}</p>
)
const Line = ({ children }: { children: ReactNode }) => <p className="text-[17px] ink-[5px]">{children}</p>
const Gold = ({ children }: { children: ReactNode }) => (
  <p className="text-[19px] font-black text-yuzu ink-[5px]">{children}</p>
)

/** Step 2: the score, how far it is from the best, and how close the great gate was. */
function Course({ fall }: { fall: Fall }) {
  const { score = 0, metres = 0, flock = 0, best } = fall
  return (
    <>
      <Big>{score.toLocaleString('en')}</Big>
      <Gold>{score > best ? 'A new best' : `${(best - score).toLocaleString('en')} short of your best`}</Gold>
      <Line>
        {FALLS[fall.how]?.why} at {fall.kmh} km/h
      </Line>
      <Line>
        {reach(metres)}, {flock} {flock === 1 ? 'bird' : 'birds'} at most
      </Line>
    </>
  )
}

/** The end of a greybox run: how you fell, and the numbers the playtest is judged on. */
export function Fell({ fall, onAgain }: { fall: Fall; onAgain: () => void }) {
  const [asking, setAsking] = useState(fall.mode === 'ask'),
    [tally, setTally] = useState(fall.tally)
  const what = FALLS[fall.how] ?? { name: 'Fell', why: '' },
    course = RULES[fall.mode].score
  const say = (said: number) => {
    setTally(answer(fall.mode, said))
    setAsking(false)
  }
  return (
    <section
      id="fell"
      className="panel animate-rise justify-end gap-1 pb-[calc(var(--bottom)+5vh)] text-center text-white short:pb-(--bottom)"
    >
      <h2 className="font-pop text-[clamp(34px,10vmin,56px)] leading-[1.1] font-normal ink-[.22em]">
        {asking ? 'What happened?' : what.name}
      </h2>
      {asking ? (
        <div className="mt-4 mb-6 grid w-[min(100%,320px)] gap-2.5">
          {GUESSES.map(({ said, text }, index) => (
            <button
              key={said}
              type="button"
              data-said={said}
              {...shortcut(String(index + 1))}
              onClick={() => say(said)}
              className="focus-ring pointer-events-auto cursor-pointer touch-manipulation rounded-2xl bg-white px-4 py-3.5 text-[18px] font-black text-ai"
            >
              {text}
            </button>
          ))}
        </div>
      ) : (
        <>
          {course ? (
            <Course fall={fall} />
          ) : (
            <>
              <Gold>{what.why}</Gold>
              <Big>{fall.kmh} km/h</Big>
              <Line>
                {fall.secs.toFixed(0)} seconds, {skids(fall.saves, fall.skids)}
              </Line>
            </>
          )}
          <Numbers of={tally} course={course} />
          <BigButton id="again" onClick={onAgain}>
            Ride again
          </BigButton>
        </>
      )}
    </section>
  )
}
