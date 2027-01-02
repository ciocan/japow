import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NOWHERE, placed, type Boards } from '../engine/board'
import { counter } from '../engine/counter'
import { play, type Controls, type Outcome, type Rank, type Screen } from '../engine/game'
import type { Friends } from '../engine/friends'
import type { FoxRide, Menu } from '../engine/fox-run'
import { FoxHud, FoxHome, FoxReset } from './fox-home'
import type { FrameReport } from '../engine/frame-meter'
import { DevMode, DevButton } from './dev-mode'
import type { Note } from '../engine/live'
import type { Size } from '../engine/minimap'
import { readMode, resortMode, RULES, type Mode } from '../engine/mode'
import { NOTHING, today, type Records } from '../engine/records'
import type { Trouble } from '../engine/stats'
import { RUSUTSU, type Place } from '../resorts'
import { BoardButton, BoardView, DailyBoard } from './board'
import { EndingView } from './ending'
import { Fell } from './fell'
import { FromIcon, immerse, useFullScreen } from './full-screen'
import { HudView } from './hud'
import { Arriving, Leave, Mountain } from './mountain'
import { PadsView } from './pads'
import { Over, Paused, PracticeEnd } from './panels'
import { RunHudView } from './run-hud'
import { SMALL } from './small-button'
import { Title } from './title'
import { Tools } from './tools'

/** Why the game could not start, for the stats and for the player. */
function explain(e: unknown): [Trouble, string] {
  const text = e instanceof Error ? e.message : ''
  if (text.startsWith('This browser')) return ['webgl', `${text} Try an up-to-date Safari or Chrome.`]
  if (text.startsWith('The map') || text.startsWith('There is no map'))
    return ['map', `${text}. The mountain cannot be drawn.`]
  return ['start', 'Japow could not start. Reload the page to try again.']
}

const UNRANKED: Rank = { place: NOWHERE, note: '' }

interface EndProps {
  result: Outcome
  rank: Rank
  onAgain: () => void
  onChoose: (daily: boolean) => void
  onSign: (name: string) => Promise<string | null>
}

/** Each game has its own end screen. */
function End({ result, rank, onAgain, onChoose, onSign }: EndProps) {
  if ('practice' in result) return <PracticeEnd attempt={result} onAgain={onAgain} />
  if ('gates' in result) return <Over result={result} onAgain={onAgain} />
  if ('tally' in result) return <Fell fall={result} onAgain={onAgain} />
  const other = () => onChoose(result.day === null)
  return <EndingView ending={result} rank={rank} onAgain={onAgain} onOther={other} onSign={onSign} />
}

const FoxPicker = lazy(() => import('./fox-picker'))

/** The whole game. React owns the screens and engine/game.ts owns everything that moves. `real` is the resort to
 *  ride, on the pages that have one. */
export function Japow({ real, friends }: { real?: Place; friends?: Friends }) {
  const app = useRef<HTMLDivElement>(null),
    view = useRef<HTMLCanvasElement>(null)
  const logo = useRef<HTMLCanvasElement>(null),
    cover = useRef<HTMLDivElement>(null)
  const controls = useRef<Controls>(null)
  const [screen, setScreen] = useState<Screen>('loading')
  const [result, setResult] = useState<Outcome | null>(null)
  const [records, setRecords] = useState<Records>(NOTHING)
  const [rank, setRank] = useState(UNRANKED)
  const [boards, setBoards] = useState<Boards | null>(null)
  const [reading, setReading] = useState(false) // the leaderboard is open
  const [lost, setLost] = useState(false)
  const [mine, setMine] = useState('') // the player's own line on it
  const place = real ?? RUSUTSU // ?resort has no page of its own
  const [mode, setMode] = useState<Mode>(friends ? 'friends' : real ? 'resort' : 'play')
  const [fox, setFox] = useState<FoxRide>(null)
  const latestFox = useRef<FoxRide>(null)
  const [lines, setLines] = useState<Menu | 'landing' | null>(null)
  const [sound, setSound] = useState(true)
  const [fps, setFps] = useState(false)
  const [report, setReport] = useState<FrameReport | null | undefined>(undefined)
  const [vibration, setVibration] = useState<boolean | null>(null)
  const [minimap, setMinimap] = useState<Size>(null)
  const [note, setNote] = useState<Note>(null) // about the others on a real mountain
  const [trouble, setTrouble] = useState('')
  const [share, setShare] = useState(0) // of a real mountain's map
  const [ridden, setRidden] = useState(false) // there is a ride to go back to
  const [telling, setTelling] = useState(false) // how to fill the screen from an icon
  // On a phone it is easy to leave the full screen by accident, and then everything moves under your thumbs.
  const left = useCallback(() => controls.current?.pause(true), []),
    full = useFullScreen(left)

  useEffect(() => {
    const stop = new AbortController()
    async function run() {
      if (!app.current || !view.current || !logo.current || !cover.current) return
      let missing = false
      const host = {
        friends,
        app: app.current,
        view: view.current,
        logo: logo.current,
        cover: cover.current,
        onScreen: (next: Screen) => {
          setScreen(next)
          if (next !== 'above') setLines(null)
          if (next !== 'riding') return
          setRidden(true)
          immerse()
        },
        onResult: setResult,
        onRecords: setRecords,
        onRank: setRank,
        onBoards: setBoards,
        onSound: setSound,
        onVibration: setVibration,
        onFps: setFps,
        onMinimap: setMinimap,
        onPart: setShare,
        onNote: setNote,
        onFox: (ride: FoxRide) => {
          latestFox.current = ride
          setFox(ride)
        },
        onLines: setLines,
        // The only trouble after the start is that the browser took the graphics away.
        onTrouble: (text: string) => {
          setTrouble(text)
          friends?.problem(text)
          if (text && !missing) counter.trouble('graphics')
          missing = !!text
        },
      }
      // The page is built once for everybody, so the address is only known here.
      const asked = friends ? 'friends' : real ? resortMode(place.map, location.search) : readMode(location.search)
      setMode(asked)
      if (!friends) counter.visit(RULES[asked].stats ? (asked === 'resort' ? place.map : asked) : '')
      try {
        controls.current = await play(host, asked, place.map, stop.signal)
      } catch (e) {
        if (stop.signal.aborted) return
        console.error(e)
        const [kind, text] = explain(e)
        setTrouble(text)
        friends?.problem(text)
        counter.trouble(kind)
      }
    }
    void run()
    return () => {
      stop.abort()
      if (friends) counter.quit()
      else counter.leave()
      controls.current = null
    }
  }, [real, place, friends])

  async function openBoard() {
    setReading(true)
    setLost(!(await controls.current?.refresh()))
  }

  const ride = () => controls.current?.ride(),
    home = () => controls.current?.home(),
    choose = (daily: boolean) => controls.current?.choose(daily),
    rules = RULES[mode],
    mountain = mode === 'resort' || mode === 'fox' || mode === 'friends',
    arriving = useMemo(() => <Arriving place={place} share={share} />, [place, share]),
    restoring = ((mode === 'fox' || !!friends) && screen !== 'loading') || screen === 'title',
    asking = screen === 'over' && placed(rank.place),
    // It would be one button too many beside your thumbs, and under the text of the view from above.
    fills = full.way !== null && screen !== 'loading' && screen !== 'riding' && (screen !== 'above' || !ridden)

  /** Save the name. Returns what is wrong with it, or null once it is on the board. */
  async function sign(name: string) {
    const said = await controls.current?.sign(name)
    if (!said || said.wrong !== undefined) return said?.wrong ?? 'No connection. Try again'
    // The rider may have closed the list and started the next line while the name went through.
    if (fox && latestFox.current !== fox) return null
    setMine(said.id)
    if (reading) document.querySelector<HTMLButtonElement>('#board[open] #close')?.focus({ preventScroll: true })
    else setReading(true)
    setRank(UNRANKED)
    return null
  }
  return (
    <div
      ref={app}
      id="app"
      data-screen={friends && screen === 'loading' ? 'waiting' : screen}
      inert={!!friends && screen !== 'riding' && screen !== 'paused'}
      data-fox={fox && !fox.home ? '' : undefined}
      data-held={asking || reading || telling || report !== undefined ? '' : undefined}
      data-fills={fills ? '' : undefined}
      data-lab={mode === 'old' ? undefined : ''}
      data-bare={rules.score ? undefined : ''}
      className="group/app fixed inset-0 touch-none font-text text-base leading-[1.4] font-bold text-ai select-none"
    >
      <canvas
        ref={view}
        id="view"
        aria-label="A snowboarder riding down a powder slope"
        className="absolute inset-0 size-full touch-none"
      />
      <div
        ref={cover}
        id="white"
        className="pointer-events-none absolute inset-0 bg-[#f3f8fe] opacity-0 transition-opacity duration-500 ease-out group-data-[screen=loading]/app:opacity-100 data-on:opacity-100 data-on:duration-[160ms]"
      />
      <HudView />
      <RunHudView />
      {fox && !fox.home && <FoxHud line={fox.line} choice={fox.choice} />}
      {mode === 'practice' && screen === 'riding' && (
        <span
          id="practice"
          className="pointer-events-none absolute bottom-(--bottom) left-(--side) text-[16px] font-black text-white ink-[4px]"
        >
          {fps ? (
            <span id="fps" className="font-mono">
              FPS
            </span>
          ) : (
            'Practice'
          )}
        </span>
      )}
      <PadsView />
      <Tools
        sound={sound}
        full={fills ? full.on : null}
        onFull={() => (full.way === 'icon' ? setTelling(true) : full.toggle())}
        onSound={() => controls.current?.toggleSound()}
        onPause={() => controls.current?.pause(true)}
        over={screen === 'over'}
        onHome={home}
      />
      {mountain && (
        <Mountain
          fox={fox}
          place={place}
          choosing={!!lines || !!friends}
          friends={!!friends}
          first={!ridden}
          minimap={minimap}
          note={note}
          onName={() => {
            setNote(null)
            controls.current?.rename()
          }}
          onMinimap={() => controls.current?.resizeMinimap()}
          onAbove={(on) => controls.current?.above(on)}
        />
      )}
      {screen === 'above' && lines && lines !== 'landing' && (
        <Suspense fallback={arriving}>
          <FoxPicker
            menu={lines}
            onSelect={(index) => controls.current?.select(index)}
            onStart={(ghost) => controls.current?.follow(ghost)}
            back={ridden ? () => controls.current?.lines(false) : undefined}
          />
        </Suspense>
      )}
      <Title
        logo={logo}
        mode={mode}
        records={records}
        day={screen === 'loading' ? null : today()}
        onGo={ride}
        onOpening={(i) => controls.current?.opening(i)}
        onFit={(setup) => controls.current?.fit(setup)}
        active={screen === 'title'}
        onDaily={() => choose(true)}
      />
      {mountain && (
        <button
          id="skip"
          type="button"
          onClick={() => controls.current?.skipLift()}
          className={`${SMALL} absolute bottom-[calc(var(--bottom)+12px)] left-1/2 hidden min-h-11 -translate-x-1/2 group-data-chair/app:group-data-[screen=riding]/app:block short:bottom-(--bottom) short:min-[740px]:left-[32%] short:min-[740px]:group-data-keys/app:left-[28%]`}
        >
          Skip to the top
          <span className="ml-2 opacity-60 group-data-touched/app:hidden pointer-coarse:hidden group-data-keys/app:inline!">
            Enter
          </span>
        </button>
      )}
      {!friends && screen === 'count' && fox?.home && (
        <FoxHome
          line={fox.line}
          choice={fox.choice}
          home={fox.home}
          place={rank.place.today}
          onTop={() => void openBoard()}
          onLines={() => controls.current?.lines(true)}
          onRetry={() => controls.current?.retry()}
          onAgain={ride}
          onGhost={fox.ghost === undefined ? undefined : () => controls.current?.ghost()}
          onLook={() => controls.current?.above(true)}
        />
      )}
      {screen === 'over' && result && (
        <End result={result} rank={rank} onAgain={ride} onChoose={choose} onSign={sign} />
      )}
      {mode === 'play' && <BoardButton onOpen={() => void openBoard()} />}
      {reading &&
        (fox?.choice.day ? (
          <DailyBoard
            day={fox.choice.day}
            rank={rank}
            onSign={sign}
            boards={boards}
            mine={mine}
            lost={lost}
            onClose={() => setReading(false)}
          />
        ) : (
          <BoardView boards={boards} mine={mine} lost={lost} onClose={() => setReading(false)} />
        ))}
      {telling && <FromIcon onClose={() => setTelling(false)} />}
      {mountain && !friends && screen === 'loading' && !trouble && arriving}
      {screen === 'paused' && (
        <Paused
          fox={fox && !fox.home ? fox.choice.line.name : undefined}
          onStop={
            friends
              ? () => {
                  counter.quit()
                  friends.finish()
                }
              : undefined
          }
          ghost={fox?.ghost}
          onGhost={() => controls.current?.ghost()}
          vibration={vibration}
          onVibration={() => controls.current?.toggleVibration()}
          real={mountain}
          onRetry={mode === 'practice' || mode === 'fox' ? ride : undefined}
          retryLabel={mode === 'fox' && !fox ? 'Start fox run' : 'Start over'}
          onResume={() => controls.current?.pause(false)}
          onHome={home}
        />
      )}
      {mode === 'practice' && (screen === 'paused' || screen === 'over') && (
        <DevButton enabled={fps} onOpen={() => setReport(controls.current?.report() ?? null)} />
      )}
      {report !== undefined && (
        <DevMode
          enabled={fps}
          report={report}
          onToggle={() => controls.current?.toggleFps()}
          onClose={() => setReport(undefined)}
        />
      )}
      {mountain && !friends && trouble && !restoring && <Leave />}
      {(!friends || restoring) &&
        trouble &&
        (restoring ? (
          <FoxReset message={trouble} />
        ) : (
          <p
            id="trouble"
            role="alert"
            className="absolute inset-x-6 bottom-[30%] text-center text-[18px] text-ai-deep select-text"
          >
            {trouble}
          </p>
        ))}
      <noscript>Japow needs JavaScript to run.</noscript>
    </div>
  )
}
