// Where the MOCK adapters keep their local files (db/mock.ts and auth/mock.ts).
// Dev only: everything is best effort and skipped on Vercel / in production builds,
// where the mock simply lives in memory.
import path from 'node:path'

/**
 * Persist to .data/ when running `next dev` locally. Force it on or off with
 * MOCK_DB_PERSIST=1 / MOCK_DB_PERSIST=0.
 */
export const persistEnabled = (): boolean =>
  process.env.MOCK_DB_PERSIST
    ? process.env.MOCK_DB_PERSIST === '1'
    : process.env.NODE_ENV !== 'production' && !process.env.VERCEL

/** Absolute path of a file inside the git-ignored .data/ folder. */
export const dataPath = (name: string): string => path.join(process.cwd(), '.data', name)
