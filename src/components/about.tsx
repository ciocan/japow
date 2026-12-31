import { Link } from '@tanstack/react-router'
import { useReducer, useSyncExternalStore, type ReactNode } from 'react'
import { TOP } from '../engine/board'
import { counter } from '../engine/counter'
import { BIG } from './big-button'
import { Away, Back, Game, LINK, PAGE } from './links'
import { useVisit } from './use-visit'

const REPO = 'https://github.com/ciocan/japow'
function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="mb-3 font-pop text-[25px] leading-tight font-normal">
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

const MOVES = [
  ['Lean', 'Slide the left thumb', 'Left and right, or A and D'],
  ['Jump', 'Touch with the right thumb', 'Space, up or W'],
  ['Flip', 'Flick the right thumb up or down', 'Up or down in the air'],
  ['Spin', 'Flick the right thumb left or right', 'Left or right in the air'],
  ['Grab', 'Keep the right thumb down, let go to land', 'Hold shift, let go to land'],
]

const FALLS = [
  ['Wash-out', 'You kept leaning through a skid.'],
  ['Edge catch', 'You yanked over to the other edge during a skid.'],
  ['Bad landing', 'You came down before the trick was round.'],
  ['Hit', 'You rode into a fence, a tree or the side of a rail.'],
]

const POINTS = [
  ['Every metre', '1'],
  ['Clean carve', '25, or 40 for a very deep one'],
  ['Whole spin', '100'],
  ['Flip', '250'],
  ['Grab', '120 a second'],
]

/** Names on the left and what they mean on the right, with a line of snow between them. */
function Pairs({ of, side }: { of: string[][]; side: string }) {
  return (
    <dl className="border-t-2 border-ai/15">
      {of.map(([name, text]) => (
        <div key={name} className={`grid ${side} gap-x-4 border-b-2 border-ai/15 py-2.5`}>
          <dt className="font-black">{name}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Another tab may turn the stats on or off. */
function watch(change: () => void) {
  window.addEventListener('storage', change)
  return () => window.removeEventListener('storage', change)
}
const counted = () => counter.on

/** The player's own switch for the stats. */
function CountMe() {
  // The page is built once for everybody, so only the browser knows what this player has chosen.
  const on = useSyncExternalStore(watch, counted, () => true),
    [, again] = useReducer((times: number) => times + 1, 0)
  return (
    <label
      htmlFor="count-me"
      className="flex min-h-12 w-fit cursor-pointer touch-manipulation items-center gap-3.5 font-black"
    >
      <input
        id="count-me"
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => {
          counter.turn(e.target.checked)
          again()
        }}
        className="focus-ring relative h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full bg-ai/60 transition-colors duration-150 before:absolute before:top-1 before:left-1 before:size-6 before:rounded-full before:bg-white before:transition-transform before:duration-150 checked:bg-shu-deep checked:before:translate-x-6"
      />
      Count my visits
    </label>
  )
}

/** What the game is, how it works and how it is made. */
export function About() {
  useVisit('about')
  return (
    <main id="about" className={PAGE}>
      <div className="mx-auto max-w-[620px]">
        <Back />

        <header className="mt-6">
          <h1 className="flex items-end gap-3 font-pop text-[clamp(50px,16vw,84px)] leading-none font-normal text-white ink-[.18em]">
            Japow
            <span aria-hidden="true" className="mb-[.08em] bird size-[.62em]" />
          </h1>
          <p className="mt-9 text-[19px] leading-normal">
            A snowboarding game about how hard you dare to carve, set in deep powder in Hokkaido. Japow is what riders
            call the snow in Japan.
          </p>
        </header>

        <Part id="ride" title="How to ride">
          <table className="w-full border-t-2 border-ai/15 text-left align-top text-[16px] leading-normal">
            <thead className="sr-only">
              <tr>
                <th scope="col">Move</th>
                <th scope="col">Touch</th>
                <th scope="col">Keys</th>
              </tr>
            </thead>
            <tbody>
              {MOVES.map(([move, touch, keys]) => (
                <tr key={move} className="border-b-2 border-ai/15 align-top">
                  <th scope="row" className="py-2.5 pr-4 font-black">
                    {move}
                  </th>
                  <td className="w-1/2 py-2.5 pr-4">{touch}</td>
                  <td className="w-2/5 py-2.5">{keys}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            The deeper you lean, the tighter you turn, and the faster the edge of the board wears. When it starts to go
            you hear it chatter, the spray grows and the rider shakes. Ease off and the edge recovers. Hold on and the
            board skids, with a moment left to save it.
          </p>
          <p>
            Clean carves make you faster. A hop on the flat is too short for a flip, so save those for a ramp or a drop.
          </p>
        </Part>

        <Part id="falls" title="One fall ends the run">
          <p>There are four ways to fall, and each is a different mistake.</p>
          <Pairs of={FALLS} side="grid-cols-[6.6em_1fr]" />
        </Part>

        <Part id="points" title="How points work">
          <Pairs of={POINTS} side="grid-cols-[1fr_1.2fr]" />
          <p>
            Every stretch of the mountain has a safe line and a brave one. White birds wait on the brave line and follow
            you once you reach them. Every point you score is doubled with one bird, tripled with two, and so on up to a
            flock of twelve. A skid scares off half of them.
          </p>
          <p>
            The mountain gets steeper down to the great gate, 1,200 metres and about a minute from the top. After that
            it only gets faster.
          </p>
        </Part>

        <Part id="daily" title="The daily mountain">
          <p>
            Every mountain is new, except this one. The daily mountain is the same for everybody who shares the date, so
            you can learn it and try again as often as you like.
          </p>
        </Part>

        <Part id="real" title="Real resorts">
          <p>
            You can also ride a mountain that exists. The ground, the forest and the lifts of{' '}
            <Link to="/resorts" className={LINK}>
              real resorts
            </Link>{' '}
            come from survey data. There are no points there and a fall ends nothing.
          </p>
        </Part>

        <Part id="leaderboard" title="The leaderboard">
          <p>
            There are two lists of {TOP}. <b className="font-black">Today</b> ranks the daily mountain and starts empty
            each day. <b className="font-black">All-time</b> ranks every run on any mountain. Make either one and you
            can leave a nickname. Each score shows whether it was ridden on mobile or desktop.
          </p>
          <p>
            Without a connection, or with Cloudflare Turnstile blocked, the game still plays but the run is not ranked.
          </p>
        </Part>

        <Part id="kept" title="What is kept">
          <p>
            When you finish a run, the server keeps a recording of your moves with the score, the time, the mountain and
            whether you were on mobile or desktop. If you leave a nickname, it keeps that and shows it to everyone.
            There are no accounts, and the game never asks for your email.
          </p>
          <p>
            On a resort the others there see where you are, how you move and your nickname. The server passes that on
            and saves none of it. It keeps no IP addresses.
          </p>
          <p>Your own best scores and your nickname stay in your browser.</p>
          <p>
            Cloudflare Turnstile checks in the background that your browser is a real one and not a script. Its{' '}
            <Away to="https://www.cloudflare.com/turnstile-privacy-policy/" className={LINK}>
              privacy addendum
            </Away>{' '}
            says what Cloudflare looks at for that. We only learn whether the check was passed.
          </p>
          <p>
            The game also counts pages opened, runs started and ended, buttons pressed, how smoothly it runs and what
            goes wrong. With the last two it keeps your browser, its version and the kind of device, such as an iPhone.
            A random ID in your browser links your visits for up to 12 months. We do not store it with your nickname or
            your recordings. The counts are deleted after three months. You can turn this off here.
          </p>
          <CountMe />
        </Part>

        <section
          aria-labelledby="made"
          className="relative mt-20 rounded-[22px] bg-ai-deep px-5 pt-9 pb-7 text-white before:snowcap before:absolute before:-inset-x-1 before:-top-[15px] before:h-[34px] sm:px-8"
        >
          <h2 id="made" className="mb-3 font-pop text-[25px] leading-tight font-normal">
            For developers
          </h2>
          <div className="space-y-4">
            <p>
              The game is written in{' '}
              <Away
                to="https://github.com/anomalyco/blood"
                className="focus-ring text-yuzu underline underline-offset-3"
              >
                Blood
              </Away>{' '}
              and compiled to a 400 KB WebAssembly file. Code makes the mountain, the rider, the birds and every sound,
              so there are no models or recordings to download. WebGL2 draws it, and the page around it is TypeScript
              and React on TanStack Start.
            </p>
            <p>
              The same moves on the same mountain always give the same score. Before a run goes on the leaderboard, the
              server rides it again from the recording and uses its own score, so sending a made-up one does nothing.
            </p>
            <p>
              The tests play the game without a browser, with simulated riders from careful to reckless. They fail if
              the course stops being fair or a dare stops paying.
            </p>
            <p>
              The code is open source under the GNU AGPL, version 3. You can use it and change it. If you put a changed
              version online, you have to share its code too.
            </p>
            <Away
              id="repo"
              to={REPO}
              className="focus-ring mt-2 inline-block rounded-2xl bg-white px-5 py-3.5 leading-none font-black text-ai"
            >
              Code on GitHub
            </Away>
          </div>
        </section>

        <p className="mt-8 text-[15px]">
          The fonts are Mochiy Pop One and Zen Maru Gothic, under the{' '}
          <Away to="https://openfontlicense.org" className={LINK}>
            SIL Open Font License
          </Away>
          .
        </p>
        <p className="mt-14 text-center">
          <Game id="play" className={`${BIG} inline-block`}>
            Play
          </Game>
        </p>
      </div>
    </main>
  )
}
