import type { ReactNode, Ref } from 'react'
import { BigButton } from './big-button'

const GLOW =
  '[filter:drop-shadow(0_0_1.4px_var(--color-ai))_drop-shadow(0_0_1.4px_var(--color-ai))_drop-shadow(0_0_1.4px_var(--color-ai))]'

interface HowProps {
  path: string
  y?: number
  touch: ReactNode
  keys: ReactNode
  air?: boolean
}

/** One control. Those for the air are not on the greybox mountain. */
function How({ path, y = 32, touch, keys, air = false }: HowProps) {
  return (
    <li
      data-air={air || undefined}
      className="w-[106px] text-center text-[15px] leading-[1.2] font-black text-white ink-[4.5px] max-[350px]:w-[92px] max-[350px]:text-[14px] group-data-lab/app:not-group-data-jumps/app:data-air:hidden"
    >
      <svg viewBox="0 0 64 64" aria-hidden="true" className="mx-auto mb-1 size-[50px] overflow-visible">
        <path d={path} className={`line-[6] ${GLOW}`} />
        <circle cx="32" cy={y} r="8" className="fill-shu stroke-white stroke-3" />
      </svg>
      <span className="hidden pointer-coarse:inline">{touch}</span>
      <span className="pointer-coarse:hidden">{keys}</span>
    </li>
  )
}

/** The way in: the logo, how to play, and one button. The mountain is already moving behind it. */
export function Title({ logo, onGo }: { logo: Ref<HTMLCanvasElement>; onGo: () => void }) {
  return (
    <main
      id="title"
      className="panel invisible -translate-y-3.5 opacity-0 transition-[opacity,translate,visibility] duration-350 group-data-[screen=title]/app:visible group-data-[screen=title]/app:translate-y-0 group-data-[screen=title]/app:opacity-100"
    >
      <h1 aria-label="Japow" className="mt-[7.5vh] w-[min(92vw,60vh,560px)] short:mt-[1vh] short:w-[min(46vw,78vh)]">
        <canvas id="logo" ref={logo} className="w-full" />
      </h1>
      <div className="mt-auto flex w-full flex-col items-center gap-[26px] short:flex-row short:items-end short:justify-between short:px-3">
        <ul className="flex justify-center gap-[clamp(6px,3vw,30px)]">
          <How path="M18 22L8 32l10 10M46 22l10 10-10 10" touch="Left thumb steers" keys="Arrows steer" />
          <How air path="M32 50V20M21 29l11-11 11 11" y={52} touch="Right thumb jumps" keys="Space jumps" />
          <How
            air
            path="M47 41a18 18 0 1 1 1-15M50 14l-1 13-12-3"
            touch="Flick it for tricks"
            keys="Arrows in the air for tricks"
          />
        </ul>
        <BigButton id="go" onClick={onGo}>
          Drop in
        </BigButton>
      </div>
    </main>
  )
}
