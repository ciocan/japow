// The way into the server. TanStack Start does the rest, with its own check that a request comes from our pages.

import start, { createServerEntry } from '@tanstack/react-start/server-entry'
import { limited } from './guard'

export default createServerEntry({
  async fetch(request, options) {
    const checked = await limited(request)
    return checked instanceof Response ? checked : start.fetch(checked, options)
  },
})
