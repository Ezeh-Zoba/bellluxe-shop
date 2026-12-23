// Shared class strings so every storefront surface matches the existing Belluxe look.
// (Same values the storefront, account and checkout screens already used inline.)

export const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em]'
export const pageWidth = 'mx-auto w-full max-w-[1600px] px-5 sm:px-9 lg:px-14'
export const button = 'font-display uppercase inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-medium transition-all duration-200 active:scale-[.98]'
export const primary = `${button} bg-brand text-on-brand hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50`
export const outline = `${button} border border-line text-ink hover:bg-panel disabled:cursor-not-allowed disabled:opacity-50`
export const inputClass = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none aria-[invalid=true]:border-danger'

/** "BELLUXE STUDIOS · Edition 01": pieces that share a name differ only by their edition, so show it wherever products are listed or chosen. */
export const productTitle = (p: { name: string; reference?: string | null }): string => (/^edition\b/i.test(p.reference ?? '') ? `${p.name} · ${p.reference}` : p.name)

/** `plural(1, 'piece')` -> "1 piece"; `plural(2, 'piece')` -> "2 pieces"; `plural(2, 'category', 'categories')`. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** Edge fade for horizontally scrolling chip rows and rails on phones (styles.css): a visible cue that there is more. */
export const fadeX = 'fade-x'

/** Labels and buttons are uppercase display type site-wide; use this for sentence-case body copy inside them. */
export const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
