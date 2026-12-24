// Store-pickup opening hours: the admin picks days and times; customers and emails see one readable line.
// Pure helpers (no server imports) so the admin form can preview exactly what the server will store.
import type { PickupSchedule } from './types'

/** Index = JS weekday (0 is Sunday). */
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
/** Shown Monday first, the way a shop lists its week. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** "14:30" -> "2:30 PM". Returns '' for anything that is not HH:MM. */
export function formatTime(t: string): string {
  if (!TIME.test(t)) return ''
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'AM' : 'PM'}`
}

function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** [1,2,3,4,5,6] -> "Monday to Saturday"; [1,3] -> "Monday and Wednesday"; all seven -> "Every day". */
export function formatDays(days: number[]): string {
  const set = new Set(days)
  if (WEEK_ORDER.every(d => set.has(d))) return 'Every day'
  const runs: number[][] = []
  for (const d of WEEK_ORDER) {
    if (!set.has(d)) continue
    const last = runs[runs.length - 1]
    if (last && WEEK_ORDER.indexOf(last[last.length - 1] as (typeof WEEK_ORDER)[number]) === WEEK_ORDER.indexOf(d) - 1) last.push(d)
    else runs.push([d])
  }
  return joinNames(runs.map(r => (r.length >= 3 ? `${DAY_NAMES[r[0]]} to ${DAY_NAMES[r[r.length - 1]]}` : joinNames(r.map(d => DAY_NAMES[d])))))
}

/** "Monday to Saturday, 10:00 AM to 6:00 PM". Empty when the schedule is missing or incomplete. */
export function formatPickupHours(s: PickupSchedule | null | undefined): string {
  if (!s || s.days.length === 0 || !formatTime(s.opens) || !formatTime(s.closes)) return ''
  return `${formatDays(s.days)}, ${formatTime(s.opens)} to ${formatTime(s.closes)}`
}
