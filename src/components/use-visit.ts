import { useEffect } from 'react'
import { counter } from '../engine/counter'

/** Count a page that is for reading. The game counts its own, since it takes a while to load. */
export function useVisit(where: string) {
  useEffect(() => {
    counter.visit(where)
    counter.ready()
    return () => counter.leave()
  }, [where])
}
