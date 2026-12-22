// Date formatting for server-rendered account pages. Pinned to Lagos time so a server in UTC
// does not show customers a time an hour off.

const lagos = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', ...opts })

const day = lagos({ day: 'numeric', month: 'short', year: 'numeric' })
const stamp = lagos({ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })

const valid = (iso: string | undefined): Date | null => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export const formatDay = (iso: string | undefined): string => { const d = valid(iso); return d ? day.format(d) : '' }
export const formatStamp = (iso: string | undefined): string => { const d = valid(iso); return d ? stamp.format(d) : '' }
