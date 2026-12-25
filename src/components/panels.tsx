import type { Result } from '../engine/hud'
import { BigButton } from './big-button'

const HEADING =
  'font-pop text-[clamp(38px,11.5vmin,60px)] leading-[1.1] font-normal text-white ink-[.22em] short:text-[34px]'

function Row({ id, name, value, record = false }: { id: string; name: string; value: string; record?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3.5 py-[3px]">
      <dt className="text-[17px] whitespace-nowrap">{name}</dt>
      <dd id={id} className={`text-right font-pop text-[19px] leading-[1.2] font-normal ${record ? 'text-yuzu' : ''}`}>
        {value}
      </dd>
    </div>
  )
}

/** The end of a run. */
export function Over({ result: r, onAgain }: { result: Result; onAgain: () => void }) {
  const best = r.newGates ? ', a new best' : r.bestGates ? `, best ${r.bestGates}` : ''
  return (
    <section
      id="over"
      className="panel animate-rise justify-end gap-1 pb-[calc(var(--bottom)+5vh)] short:pb-(--bottom)"
    >
      <h2 className={HEADING}>Snowed under</h2>
      <p
        id="points"
        className="font-pop text-[clamp(54px,17vmin,92px)] leading-[1.08] text-white tabular-nums ink-[.18em] short:text-[52px]"
      >
        {r.gates}
      </p>
      <p
        id="record"
        className="min-h-[1.4em] text-[18px] font-black text-yuzu ink-[5px]"
      >{`${r.gates === 1 ? 'gate' : 'gates'}${best}`}</p>
      <dl className="mt-3 mb-10 w-[min(100%,320px)] text-white ink-[5px] short:mt-1 short:mb-6">
        <Row id="most" name="Points" value={r.points.toLocaleString('en')} record={r.newPoints} />
        <Row id="far" name="Distance" value={`${r.metres.toLocaleString('en')} m`} />
        <Row id="trick" name="Best trick" value={r.trick} />
      </dl>
      <BigButton id="again" onClick={onAgain}>
        Ride again
      </BigButton>
    </section>
  )
}

export function Paused({ onResume }: { onResume: () => void }) {
  return (
    <section id="paused" className="panel justify-center gap-10 bg-ai-deep/42">
      <h2 className={HEADING}>Paused</h2>
      <BigButton id="resume" onClick={onResume}>
        Keep riding
      </BigButton>
    </section>
  )
}
