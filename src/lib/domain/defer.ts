// Run slow, non-critical work (emails) after the HTTP response has been sent, so webhooks return
// 200 fast and the customer is not kept waiting on the mail provider.
//
// Inside a Next.js request (route handler or server action) this uses `after()`. Outside a request
// scope (scripts, tests) `after()` throws, so the task simply runs inline and is awaited.
// The task must never throw into the caller: failures are logged only.
import { after } from 'next/server'
import { errorMessage } from './util'

export async function defer(label: string, task: () => Promise<unknown>): Promise<void> {
  const run = async () => {
    try {
      await task()
    } catch (e) {
      console.error(`[domain] deferred task "${label}" failed: ${errorMessage(e)}`)
    }
  }
  try {
    after(run)
    return
  } catch {
    // not inside a request scope
  }
  await run()
}
