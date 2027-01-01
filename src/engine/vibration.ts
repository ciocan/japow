// The ride chooses one pulse per picture. Only the browser knows whether
// a motor is available. Drop the switch if the device refuses the request.
type Send = (pulse: number | number[]) => boolean

export class Vibration {
  enabled: boolean | null
  private active = false

  constructor(
    private readonly send: Send | undefined,
    private readonly change: (on: boolean | null) => void,
  ) {
    this.enabled = send ? false : null
    change(this.enabled)
  }

  toggle() {
    if (this.enabled === null) return
    this.enabled = !this.enabled
    if (!this.enabled) this.stop()
    this.change(this.enabled)
  }

  play(pulse: number) {
    if (!pulse || !this.enabled) return
    this.start(pulse === -1 ? [40, 30, 70] : pulse === -2 ? [20, 60, 20, 60, 60] : pulse)
  }

  stop() {
    if (this.active) this.start(0)
  }

  private start(pulse: number | number[]) {
    try {
      if (this.send?.(pulse)) {
        this.active = pulse !== 0
        return
      }
    } catch {
      // A browser may expose the method but block its use on this page.
    }
    this.active = false
    this.enabled = null
    this.change(null)
  }
}
