import type { ReactNode } from 'react'
import { shortcut } from '../engine/menu'

/** The look of it, for links too. */
export const BIG =
  'focus-ring pointer-events-auto relative min-w-[228px] cursor-pointer touch-manipulation rounded-[22px] bg-linear-to-b/srgb from-shu from-60% to-shu-deep px-[50px] pt-6 pb-5 font-pop text-[27px] leading-none font-normal text-white shadow-[0_6px_0_#7c1a0e,0_14px_26px_rgb(15_34_80/.32)] transition-[translate,box-shadow] duration-[90ms] before:snowcap before:absolute before:-inset-x-[5px] before:-top-[13px] before:h-[29px] before:transition-[translate,rotate,opacity] before:duration-300 active:translate-y-[5px] active:shadow-[0_1px_0_#7c1a0e,0_6px_12px_rgb(15_34_80/.32)] active:before:translate-y-[46px] active:before:rotate-2 active:before:opacity-0'

/** A torii-red button with a drift on top. Pressing it knocks the snow off. */
export function BigButton({ id, onClick, children }: { id: string; onClick: () => void; children: ReactNode }) {
  return (
    <button id={id} {...shortcut('Enter')} type="button" onClick={onClick} className={BIG}>
      {children}
    </button>
  )
}
