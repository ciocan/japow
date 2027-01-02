// The score and the small card fit in local storage. All the poses from
// both resorts do not. Keep one binary ride per path and one for today.
const RIDES = 'rides'
const slot = (id: string) => (id.startsWith('daily-') ? 'daily' : id)

export type Archive = {
  read: (id: string, score: number) => unknown
  keep: (id: string, score: number, bytes: Uint8Array<ArrayBuffer>) => Promise<void>
  close: () => void
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('japow-fox', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(RIDES)
    request.onblocked = () => {
      // Another tab can hold an older version open. Do not hold up the ride.
      request.onsuccess = () => request.result.close()
      reject(new Error('The previous tab has the ghosts open'))
    }
    request.addEventListener('error', () => reject(new Error('Ghosts are unavailable')))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

/** Read this mountain's ghosts once, while loading the survey. */
export async function archive(ids: string[]): Promise<Archive | undefined> {
  let db: IDBDatabase | undefined
  try {
    const store = await open()
    db = store
    const rows = new Map<string, { score: number; bytes: unknown }>()
    if (ids.length)
      await new Promise<void>((resolve, reject) => {
        const tx = store.transaction(RIDES)
        tx.oncomplete = () => resolve()
        tx.addEventListener('abort', () => reject(new Error('The ghost could not be kept')))
        for (const id of ids) {
          const get = tx.objectStore(RIDES).get(slot(id))
          get.onsuccess = () => {
            const row: unknown = get.result
            if (
              row &&
              typeof row === 'object' &&
              'id' in row &&
              row.id === id &&
              'score' in row &&
              typeof row.score === 'number' &&
              'bytes' in row
            )
              rows.set(id, { score: row.score, bytes: row.bytes })
          }
        }
      })
    return {
      read(id, score) {
        const row = rows.get(id)
        return row?.score === score ? row.bytes : undefined
      },
      keep(id, score, bytes) {
        rows.set(id, { score, bytes })
        return new Promise<void>((resolve, reject) => {
          const tx = store.transaction(RIDES, 'readwrite')
          tx.oncomplete = () => resolve()
          tx.addEventListener('abort', () => reject(new Error('The ghost could not be kept')))
          tx.objectStore(RIDES).put({ id, score, bytes }, slot(id))
        })
      },
      close: () => store.close(),
    }
  } catch {
    db?.close()
    return undefined
  }
}
