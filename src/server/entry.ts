// The way into the server. TanStack Start does the rest, with its own check that a request comes from our pages.

import start, { createServerEntry } from '@tanstack/react-start/server-entry'
import { limited } from './guard'

export default createServerEntry({
  async fetch(request, options) {
    // The local Worker already handles WebSocket upgrades on Vite's port.
    // Send only the origin to the local group server. A built page connects to it directly.
    if (
      import.meta.env.DEV &&
      request.method === 'GET' &&
      request.headers.get('upgrade')?.toLowerCase() === 'websocket' &&
      new URL(request.url).pathname === '/ws/fox'
    ) {
      return fetch('http://127.0.0.1:9410/ws/fox', {
        headers: { Upgrade: 'websocket', Origin: request.headers.get('origin') ?? '' },
      })
    }
    const checked = await limited(request)
    return checked instanceof Response ? checked : start.fetch(checked, options)
  },
})
