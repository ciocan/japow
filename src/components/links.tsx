import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { shortcut } from '../engine/menu'

export const LINK = 'focus-ring font-black text-shu-deep underline decoration-2 underline-offset-3'

/** The look of a page that is for reading. */
export const PAGE =
  'min-h-dvh bg-linear-to-b from-sky to-[#f3f8fe] to-[560px] px-(--side) pt-(--top) pb-[calc(var(--bottom)+40px)] font-text text-[17px] leading-[1.6] font-bold text-ai [-webkit-touch-callout:default]'

/** An arrow to the left, in the colour of the words beside it. */
export function Arrow({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`mr-1 size-5 ${className}`}>
      <path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** A link to another site. It opens in a new tab, so that the game is still there. */
export function Away({ to, children, ...rest }: { to: string; id?: string; className: string; children: ReactNode }) {
  return (
    <Link to={to} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  )
}

/** The way to the game. Without `exact`, a link to / would count as the current page everywhere. */
export function Game({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  return (
    <Link
      id={id}
      {...shortcut(id === 'back' ? 'Escape' : 'Enter')}
      to="/"
      activeOptions={{ exact: true }}
      className={className}
    >
      {children}
    </Link>
  )
}

/** The same, at the top of a page. */
export function Back() {
  return (
    <Game id="back" className="focus-ring -ml-1 inline-flex h-11 items-center px-1 font-black">
      <Arrow />
      Back to the game
    </Game>
  )
}
