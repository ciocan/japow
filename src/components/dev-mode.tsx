import { useState } from 'react'
import { describeFrames, slowestFrames, type FrameReport } from '../engine/frame-meter'
import { shortcut } from '../engine/menu'
import { Modal } from './modal'
import { SMALL } from './small-button'

export function DevButton({ enabled, onOpen }: { enabled: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      id="dev-open"
      aria-haspopup="dialog"
      {...shortcut('T')}
      onClick={onOpen}
      className="focus-ring absolute top-[calc(var(--top)-4px)] left-[calc(var(--side)-6px)] flex h-12 cursor-pointer touch-manipulation items-center gap-1.5 px-1.5 text-[16px] font-black text-white ink-[4px]"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-ai stroke-[6]">
        <path d="M4 17V9 M10 17V3 M16 17V6" />
        <path
          d="M4 17V9 M10 17V3 M16 17V6"
          className={enabled ? 'stroke-yuzu stroke-[3]' : 'stroke-white stroke-[3]'}
        />
      </svg>
      Dev mode
    </button>
  )
}

interface Props {
  enabled: boolean
  report: FrameReport | null
  onToggle: () => void
  onClose: () => void
}

export function DevMode({ enabled, report: r, onToggle, onClose }: Props) {
  const [copy, setCopy] = useState<'Copy report' | 'Copied' | 'Select text'>('Copy report')
  async function send(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopy('Copied')
    } catch {
      setCopy('Select text')
    }
  }
  return (
    <Modal id="dev" title="Dev mode" onClose={onClose}>
      <section className="flex w-[min(100%,372px)] flex-col items-center gap-5 short:w-[min(100%,648px)] short:flex-row short:justify-around short:gap-4">
        <div className="flex flex-col items-center gap-3 text-center short:gap-2">
          <h2 className="font-pop text-[26px] short:text-[22px]">Dev mode</h2>
          <p className="max-w-[258px] text-sm leading-tight text-shade">
            {enabled
              ? 'The counter shows the last second. Pause to see the whole run.'
              : 'See frames per second and frame times in Practice.'}
          </p>
          <button
            type="button"
            id="toggle-fps"
            {...shortcut('G')}
            aria-pressed={enabled}
            onClick={onToggle}
            className={`${SMALL} flex min-h-11 items-center gap-3 py-2!`}
          >
            Show FPS{' '}
            <span aria-hidden="true" className={`w-12 rounded-lg py-1 text-[15px] ${enabled ? 'bg-yuzu' : 'bg-shade'}`}>
              {enabled ? 'On' : 'Off'}
            </span>
          </button>
        </div>
        {r && (
          <div className="flex w-full max-w-[340px] flex-col items-center gap-3 short:gap-2">
            {copy === 'Select text' ? (
              <textarea
                readOnly
                aria-label="Frame report"
                className="h-32 w-full touch-auto rounded-xl bg-white p-3 text-sm text-ai select-text"
                onFocus={(e) => e.target.select()}
                value={describeFrames(r)}
              />
            ) : (
              <>
                <section
                  id="frame-report"
                  aria-label="Browser frames"
                  className="w-full rounded-2xl bg-ai px-4 py-3 text-sm leading-snug tabular-nums short:py-2"
                >
                  <h3 className="flex items-baseline justify-between gap-1">
                    <strong className="font-pop text-[23px] text-yuzu short:text-[20px]">{r.fps} FPS</strong>
                    <span>
                      {r.mean} ms · {r.seconds} s
                    </span>
                  </h3>
                  <p>
                    {r.slow} of {r.frames} over 25 ms · {r.longest} ms peak
                  </p>
                  {r.slowest && <p>{slowestFrames(r)}</p>}
                  <p className="mt-2 border-t border-white/20 pt-2 text-shade short:mt-1 short:pt-1">
                    Last frame · {r.width} × {r.height} · Detail {r.detail}%
                  </p>
                  <p>
                    {r.calls} draws · {r.tris.toLocaleString('en')} triangles
                  </p>
                </section>
                <button
                  type="button"
                  id="copy-frames"
                  {...shortcut('C')}
                  className={`${SMALL} min-h-11`}
                  onClick={() => void send(describeFrames(r))}
                >
                  {copy}
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </Modal>
  )
}
