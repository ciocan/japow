import { useEffect, useRef, useState } from 'react'
import { play, type Controls, type Screen } from '../engine/game'
import type { Fall } from '../engine/edge'
import type { Result } from '../engine/hud'
import { readMode, RULES, type Mode } from '../engine/mode'
import { NOTHING, today, type Ending, type Records } from '../engine/records'
import { EndingView } from './ending'
import { Fell } from './fell'
import { HudView } from './hud'
import { PadsView } from './pads'
import { Over, Paused } from './panels'
import { RunHudView } from './run-hud'
import { Title } from './title'
import { Tools } from './tools'

function explain(e: unknown) {
  const text = e instanceof Error ? e.message : ''
  if (text.startsWith('This browser')) return `${text} Try an up-to-date Safari or Chrome.`
  return 'Japow could not start. Reload the page to try again.'
}

interface EndProps {
  result: Result | Fall | Ending
  onAgain: () => void
  onChoose: (daily: boolean) => void
}

/** Each game has its own end screen. */
function End({ result, onAgain, onChoose }: EndProps) {
  if ('gates' in result) return <Over result={result} onAgain={onAgain} />
  if ('tally' in result) return <Fell fall={result} onAgain={onAgain} />
  return <EndingView ending={result} onAgain={onAgain} onOther={() => onChoose(result.day === null)} />
}

/** The whole game. React owns the screens and engine/game.ts owns everything that moves. */
export function Japow() {
  const app = useRef<HTMLDivElement>(null),
    view = useRef<HTMLCanvasElement>(null)
  const logo = useRef<HTMLCanvasElement>(null),
    cover = useRef<HTMLDivElement>(null)
  const controls = useRef<Controls>(null)
  const [screen, setScreen] = useState<Screen>('loading')
  const [result, setResult] = useState<Result | Fall | Ending | null>(null)
  const [records, setRecords] = useState<Records>(NOTHING)
  const [mode, setMode] = useState<Mode>('play')
  const [sound, setSound] = useState(true)
  const [trouble, setTrouble] = useState('')

  useEffect(() => {
    const stop = new AbortController()
    async function run() {
      if (!app.current || !view.current || !logo.current || !cover.current) return
      const host = {
        app: app.current,
        view: view.current,
        logo: logo.current,
        cover: cover.current,
        onScreen: setScreen,
        onResult: setResult,
        onRecords: setRecords,
        onSound: setSound,
        onTrouble: setTrouble,
      }
      // The page is built once for everybody, so the address is only known here.
      const asked = readMode(location.search)
      setMode(asked)
      try {
        controls.current = await play(host, asked, stop.signal)
      } catch (e) {
        if (stop.signal.aborted) return
        console.error(e)
        setTrouble(explain(e))
      }
    }
    void run()
    return () => {
      stop.abort()
      controls.current = null
    }
  }, [])

  const ride = () => controls.current?.ride(),
    choose = (daily: boolean) => controls.current?.choose(daily),
    rules = RULES[mode]
  return (
    <div
      ref={app}
      id="app"
      data-screen={screen}
      data-lab={mode === 'old' ? undefined : ''}
      data-bare={rules.score ? undefined : ''}
      data-still={rules.jumps ? undefined : ''}
      className="group/app fixed inset-0 touch-none font-text text-base leading-[1.4] font-bold text-ai select-none"
    >
      <canvas
        ref={view}
        id="view"
        aria-label="A snowboarder with fox ears riding down a powder slope"
        className="absolute inset-0 size-full touch-none"
      />
      <div
        ref={cover}
        id="white"
        className="pointer-events-none absolute inset-0 bg-[#f3f8fe] opacity-0 transition-opacity duration-500 ease-out group-data-[screen=loading]/app:opacity-100 data-on:opacity-100 data-on:duration-[160ms]"
      />
      <HudView />
      <RunHudView />
      <PadsView />
      <Tools
        sound={sound}
        onSound={() => controls.current?.toggleSound()}
        onPause={() => controls.current?.pause(true)}
      />
      <Title
        logo={logo}
        mode={mode}
        records={records}
        day={screen === 'loading' ? null : today()}
        onGo={ride}
        onDaily={() => choose(true)}
      />
      {screen === 'over' && result && <End result={result} onAgain={ride} onChoose={choose} />}
      {screen === 'paused' && <Paused onResume={() => controls.current?.pause(false)} />}
      {trouble && (
        <p
          id="trouble"
          role="alert"
          className="absolute inset-x-6 bottom-[30%] text-center text-[18px] text-ai-deep select-text"
        >
          {trouble}
        </p>
      )}
      <noscript>Japow needs JavaScript to run.</noscript>
    </div>
  )
}
