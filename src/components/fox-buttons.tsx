import { FoxBook, dailyFox, anywhere, type Progress } from '../engine/fox-book'
import { LINES } from '../engine/fox-index'
import { shortcut } from '../engine/menu'
import { today } from '../engine/records'

export function FoxIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 42 38" className="size-8 shrink-0 overflow-visible">
      <path
        d="M5 17Q2 8 4 2Q11 4 16 10Q21 9 26 10Q31 4 38 2Q40 8 37 17L40 25Q29 28 24 34Q21 36 18 34Q13 28 2 25Z"
        className="fill-fox stroke-ai stroke-[2.4] [stroke-linejoin:round]"
      />
      <path d="m7 7 6 5-5 3zm28 0-6 5 5 3z" className="fill-ai" />
      <path d="M5 24Q14 20 21 29Q28 20 37 24Q29 26 24 32Q21 35 18 32Q13 26 5 24Z" fill="white" />
      <path
        d="M12 19q1 0 3 2m15-2q-1 0-3 2m-8 9h4l-2 2z"
        className="fill-ai stroke-ai stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round]"
      />
    </svg>
  )
}

const gold =
  'focus-ring pointer-events-auto relative flex min-h-12 cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-2xl bg-linear-to-b from-[#ffdf88] to-yuzu px-2 font-pop leading-tight text-ai shadow-[0_4px_0_#b5551e,0_8px_15px_#0f225044] active:shadow-[inset_0_3px_0_#b5551e40]'

const daily = (day: string) => '/' + dailyFox(LINES, day).line.resort + '?fox=daily'

/** Draw on the way out. Looking at the title or backing out of a load never spends a line. */
export function FoxButtons({ day }: { day: string | null }) {
  return (
    <nav
      id="fox-buttons"
      aria-label="Fox runs"
      className="flex w-[328px] max-w-full items-stretch gap-3 max-[350px]:w-[284px] max-[350px]:gap-2"
    >
      <a
        id="fox-go"
        {...shortcut('X')}
        className={
          gold +
          ' flex-1 px-1 text-center text-[16px] whitespace-nowrap max-[350px]:gap-1 max-[350px]:text-[14px] [&>svg]:size-7 max-[350px]:[&>svg]:size-6'
        }
        href="/rusutsu?fox=any"
        onClick={(e) => {
          e.currentTarget.href = anywhere(new FoxBook(LINES).choose())
        }}
      >
        <FoxIcon />
        Follow the fox
      </a>
      <a
        id="fox-today"
        {...shortcut('Y')}
        className={gold + ' w-[38%] px-1 text-center text-[14px] whitespace-nowrap max-[350px]:text-[13px]'}
        href={day ? daily(day) : '/rusutsu?fox=daily'}
        onClick={(e) => {
          e.currentTarget.href = daily(today())
        }}
      >
        Daily fox run
      </a>
    </nav>
  )
}

export function FriendsLink() {
  return (
    <a
      id="friends-link"
      {...shortcut('W')}
      href="/friends"
      className="focus-ring pointer-events-auto flex w-[328px] max-w-full items-center justify-center gap-2 rounded-2xl bg-ai font-pop text-[16px] text-white shadow-[0_4px_0_#0f2250,0_8px_15px_#0f225038] active:bg-ai-deep active:shadow-none max-[350px]:w-[284px]"
    >
      <svg viewBox="0 0 38 25" className="w-8 shrink-0" fill="#ffc94d" aria-hidden="true">
        <g>
          <circle cx="8" cy="9" r="4" />
          <path d="M1 22v-3a7 5 0 0 1 14 0v3z" />
          <circle cx="30" cy="9" r="4" />
          <path d="M23 22v-3a7 5 0 0 1 14 0v3z" />
        </g>
        <g fill="white" stroke="#17326b" strokeWidth="2">
          <circle cx="19" cy="7" r="6" />
          <path d="M9 24v-4a10 7 0 0 1 20 0v4z" />
        </g>
      </svg>
      Ride with friends
    </a>
  )
}

export function ResortFox({ map }: { map: string }) {
  return (
    <nav id="fox-here" aria-label="Fox runs" className="flex items-center justify-center gap-2">
      <a
        id="fox-go"
        {...shortcut('X')}
        href={'/' + map + '?fox=go'}
        className={gold + ' px-3 text-[16px] max-[350px]:text-[14px]'}
      >
        <FoxIcon />
        Follow the fox
      </a>
      <a
        id="fox-list"
        {...shortcut('L')}
        href={'/' + map + '?fox'}
        className="focus-ring pointer-events-auto relative flex min-h-12 items-center rounded-2xl bg-white px-3 font-pop text-[15px] text-ai shadow-[0_4px_0_#7992be] max-[350px]:text-[14px]"
      >
        Fox runs
      </a>
    </nav>
  )
}

function Mark({ on, children }: { on: boolean; children: string }) {
  return (
    <span className={on ? 'text-[#a2ffe5]' : 'text-white/75'}>
      <span aria-hidden="true">{on ? '✓' : '○'}</span>
      <span className="sr-only">{on ? 'Earned' : 'Goal'}</span> {children}
    </span>
  )
}

export function FoxMarks({
  progress,
  label,
}: {
  progress: Pick<Progress, 'clean' | 'accuracy' | 'chain'>
  label: string
}) {
  return (
    <div
      className="flex items-center justify-center gap-3 text-[14px] font-black leading-snug max-[355px]:gap-1.5"
      aria-label={label}
    >
      <Mark on={progress.clean}>No falls</Mark>
      <Mark on={progress.accuracy >= 80}>80% on track</Mark>
      <Mark on={progress.chain}>×3 tricks</Mark>
    </div>
  )
}
