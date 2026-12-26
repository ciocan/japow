import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  let moved = false
  // Going to another page starts at its top, and going back finds the place again. The first page is left to the
  // browser, or the router would scroll to the top once the scripts arrive, even if the reader has started.
  const router = createRouter({ routeTree, scrollRestoration: () => moved })
  router.subscribe('onBeforeLoad', (e) => {
    moved ||= e.fromLocation !== undefined
  })
  return router
}
