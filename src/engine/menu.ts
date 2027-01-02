/** Use the same key on the screen and for a screen reader. */
export function shortcut(key: string) {
  return { 'aria-keyshortcuts': key, 'data-key': key === 'Escape' ? 'Esc' : key }
}

const typing = (e: KeyboardEvent) =>
  e.defaultPrevented ||
  e.isComposing ||
  e.ctrlKey ||
  e.metaKey ||
  e.altKey ||
  (e.target instanceof Element && !!e.target.closest('input:not([type=radio]), select, textarea, [contenteditable]'))

/** Keep the controls for riding out of forms, dialogs and browser shortcuts. */
export const reserved = (e: KeyboardEvent) =>
  typing(e) ||
  (e.target instanceof Element && !!e.target.closest('input, dialog')) ||
  // The target can be the page when a form inside a dialog has just gone away.
  !!document.querySelector('dialog[open]')

/** Use the visible button, link or field. The title stays mounted throughout a ride. */
export function menu(e: KeyboardEvent) {
  if (e.repeat || e.shiftKey || typing(e)) return
  const screen = document.querySelector<HTMLElement>('#app:not([inert])')?.dataset.screen
  if (screen === 'riding') return
  const dialog = document.querySelector('dialog[open]')
  if (dialog && e.key === 'Escape') return
  // In the game Enter uses the current map choice and the guard after a fall.
  if (e.key === 'Enter' && (screen || (e.target instanceof Element && e.target.closest('button, a')))) return
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key
  for (const el of (dialog ?? document).querySelectorAll<HTMLElement>('[data-key]')) {
    if (el.getAttribute('aria-keyshortcuts') !== key || el.closest('[inert], :disabled') || !el.getClientRects().length)
      continue
    e.preventDefault()
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.focus()
    else {
      // Return to the opener after Escape. Keep the arrows on a newly selected tab.
      if (el.matches('[aria-haspopup=dialog], [role=tab]')) el.focus({ preventScroll: true })
      el.click()
    }
    return
  }
}
