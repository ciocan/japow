import { Link } from '@tanstack/react-router'
import { useReducer, useSyncExternalStore, type ReactNode } from 'react'
import { SEASON, TOP } from '../engine/board'
import { counter } from '../engine/counter'
import { shortcut } from '../engine/menu'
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
  ['Press', 'Slide the left thumb up for nose or down for tail', 'Up and down, or W and S'],
  ['Butter', 'Slide sideways during a press', 'Lean during a press'],
  ['Brake', 'Pull farther down on the left', 'Hold B'],
  ['Jump', 'Tap with the right thumb', 'Space'],
  ['Flip', 'Flick up or down on the right', 'I or K'],
  ['Spin', 'Flick left or right on the right', 'J or L'],
  ['Grab', 'Hold the right thumb in the air', 'Hold Shift'],
  ['Japan grab', 'Swipe up on the right in the air', 'Hold Shift, then press Up'],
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
  ['Half spin', '25 for a 180, 100 for a 360'],
  ['Press', '45 a second for up to four seconds'],
  ['Butter', '65 per half turn plus the press'],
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
        <nav className="flex items-center justify-between max-[365px]:text-[15px]">
          <Back />
          <Link id="updates-link" to="/updates" {...shortcut('U')} className={`${LINK} inline-flex h-11 items-center`}>
            Updates
          </Link>
        </nav>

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
          <p>Every mode uses the same controls. Pause with P or Esc to see them while you ride.</p>
          <p>
            At the title, press Enter to drop in. P opens Practice, A opens About, U opens Updates, R opens Real
            resorts, T shows the top 10 and D starts the daily mountain. Choose a resort with 1 or 2. Esc goes back or
            closes a dialog.
          </p>
          <p>
            Tab and Shift+Tab move through a menu. Arrows change an option and Enter chooses it. In Practice, press O to
            choose where to start or E for board setup. U saves the setup. Shortcuts stay off while you type a name.
          </p>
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
                  <td className="w-[45%] py-2.5 pr-4">{touch}</td>
                  <td className="w-[32%] py-2.5">{keys}</td>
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
            Ease out of a carve before jumping or pressing. Let the board come flat, then tap or flick. A spin or flip
            starts on the snow and includes the jump. One sideways flick or a press of J or L gives you a 180. A hop on
            the flat is too short for a flip, so save it for a ramp or a drop. Let go of a grab before you land.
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
            <Link to="/resorts" {...shortcut('R')} className={LINK}>
              real resorts
            </Link>{' '}
            come from survey data. In a free ride there are no points and a fall ends nothing.
          </p>
          <p>
            Press O to see the mountain from above. Press Tab, then Up or Down to pick a run or a lift. Enter takes you
            there. To choose another spot, move the ring with W, A, S and D and press Enter. Esc goes back to your ride.
          </p>
          <p>
            To catch a lift, pick its name or ride slowly into the queue facing the way the lift goes. Let the rider
            free the back boot and skate to the line. For a gondola the rider takes the board off and walks in. Enter
            skips the climb. At the top, wait for the rider to clear the ramp and strap in.
          </p>
        </Part>

        <Part id="fox-runs" title="Fox runs">
          <p>
            Choose Follow the fox or press X. From the title the fox can take you to either resort. From a resort it
            stays there. Choose Fox runs or press L to pick a line. Tap the turns on the mountain or use the arrows and
            Enter. Press R to change resorts.
          </p>
          <p>
            Choose Ride with friends or press W. Pick a line and share the link with up to five friends. Everyone
            chooses Ready. The host starts the run. Each rider gets the same turns and jumps, with their own fox and
            birds. You can pass right through each other.
          </p>
          <p>
            The highest score at the finish wins. Pausing stops only your board. You have one minute after the first
            rider finishes and eight minutes in all. Vote for Ride again with R or New line with N. A tie picks a new
            line. If you arrive during a run, join in on the next one.
          </p>
          <p>
            Choose Daily fox run or press Y on the title. Everyone on the same date gets the same snow, turns, birds and
            five jumps. Ride again keeps the challenge. Next line takes you back to an ordinary fox run.
          </p>
          <p>
            Follow the prints to keep your speed on flatter snow. Carve the bends with the fox for an extra 50 points.
            Link turns for up to 100 extra each, even in powder. The gold paw doubles carves and tricks. Hold the centre
            for three seconds for more. At each group of birds, choose one on the prints or two off to the side. Each
            bird adds 2% to the points that follow.
          </p>
          <p>
            Straighten up at the two gold arrows and try a trick. Land different tricks to build a chain. A fall costs
            half your birds and 15% of your points or 500 points, whichever is more. Pause and choose Tricks &amp;
            scoring for the moves.
          </p>
          <p>
            Enter starts the next line. R repeats the same turns and jumps. G brings back your best ride in blue. Press
            C for your scorecard. On the list, earn a mark for a ride with no falls, 80% on track or a ×3 trick chain.
          </p>
        </Part>

        <Part id="leaderboard" title="The leaderboard">
          <p>
            <b className="font-black">Today</b> ranks the top {TOP} on the daily mountain.{' '}
            <b className="font-black">Season {SEASON}</b> ranks the top {TOP} across all scored mountains this season.
            Make either list and you can leave a nickname. Each score shows whether you rode on mobile or desktop.
          </p>
          <p>
            The Daily fox run has its own top {TOP}. Press T at the finish to see your place and N to type a nickname if
            you made the list. From the title press T then 4 to see the same scores.
          </p>
          <p>
            A new season starts both lists and your personal bests from scratch. Open Top {TOP} and choose
            {SEASON > 2 ? ' Past seasons' : ' Season 1'} to see the final standings. Pick a date for that day's top{' '}
            {TOP}. Your own best appears if this browser still has it.
          </p>
          <p>
            Without a connection, or with Cloudflare Turnstile blocked, the game still plays but the run is not ranked.
          </p>
        </Part>

        <Part id="kept" title="What is kept">
          <p>
            When you finish a ranked run, the server keeps a recording of your moves with the score, the time, the
            mountain and whether you were on mobile or desktop. If you leave a nickname, it keeps that and shows it to
            everyone. There are no accounts, and the game never asks for your email.
          </p>
          <p>
            On a free ride the others there see where you are, how you move and your nickname. The server passes that on
            and saves none of it. It keeps no IP addresses.
          </p>
          <p>
            Your personal bests stay in this browser, including those from earlier seasons. In Practice your score,
            distance and moves stay on your device. The detailed frame report in Dev mode is yours to copy.
          </p>
          <p>
            In a group, anyone with the link can join and see your name, score, position and moves. The live server
            holds your place for 30 seconds if you lose the connection. When everyone leaves, the group and its scores
            go away. Group scores stay off the public boards and leave your solo bests alone.
          </p>
          <p>
            On a solo fox run this browser remembers your lines, marks, jumps and scores. The scorecard and ghost of
            your best ride stay on this device. The ghost plays back where you rode and how you moved. Only the Daily
            fox run sends your moves for a leaderboard check when you finish.
          </p>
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
              and compiled to WebAssembly. Code makes the mountain, the rider, the birds and every sound, so there are
              no models or recordings to download. WebGL2 draws it, and the page around it is TypeScript and React on
              TanStack Start.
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
