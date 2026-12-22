// In-process keyed mutex. Serialises work on the same key (e.g. one order) so a webhook and a
// callback racing on the same payment cannot both pass the idempotency check.
//
// Limitation: this protects a single server instance only. On a multi-instance deployment the
// live Db adapter must make the pending -> paid transition itself atomic (Firestore transaction).

// Stored on globalThis so every Next.js route/action bundle in the same process shares one queue.
const g = globalThis as typeof globalThis & { __blLocks?: Map<string, Promise<void>> }
const queues = (g.__blLocks ??= new Map<string, Promise<void>>())

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>(resolve => {
    release = resolve
  })
  const chained = previous.then(() => current)
  queues.set(key, chained)
  await previous // never rejects: it only ever resolves when the previous holder releases
  try {
    return await fn()
  } finally {
    release()
    if (queues.get(key) === chained) queues.delete(key)
  }
}

export const orderLockKey = (orderId: string): string => `order:${orderId}`
