import { useEffect, useRef, type ReactNode } from 'react'
import { shortcut } from '../engine/menu'
import { SMALL } from './small-button'

interface Props {
  id: 'board' | 'from-icon' | 'dev' | 'fox-card' | 'fox-help'
  title: string
  onClose: () => void
  children: ReactNode
}

/** Keep Tab inside the panel and return focus to the button that opened it. */
export function Modal({ id, title, onClose, children }: Props) {
  const panel = useRef<HTMLDialogElement>(null),
    back = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    back.current?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])
  return (
    <dialog
      id={id}
      ref={panel}
      aria-label={title}
      onClose={(e) => {
        if (e.currentTarget.open) return
        // Saving a name removes the form that opened the board.
        if (document.activeElement === document.body && id === 'board') document.getElementById('top')?.focus()
        onClose()
      }}
      className={`panel pointer-events-auto! size-full max-h-none max-w-none animate-rise justify-center bg-ai-deep/95 text-white not-open:hidden ${id !== 'from-icon' ? 'gap-3 short:gap-2' : 'gap-5 short:gap-3'}`}
    >
      {children}
      <button
        ref={back}
        id="close"
        {...shortcut('Escape')}
        type="button"
        onClick={() => panel.current?.close()}
        className={SMALL}
      >
        Back
      </button>
    </dialog>
  )
}
