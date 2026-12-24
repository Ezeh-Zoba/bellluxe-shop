// Shared class strings so every storefront surface matches the existing Belluxe look.
// (Same values the storefront, account and checkout screens already used inline.)

export const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em]'
export const pageWidth = 'mx-auto w-full max-w-[1600px] px-5 sm:px-9 lg:px-14'
export const button = 'font-display uppercase inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium sm:min-h-12 sm:px-6 transition-all duration-200 active:scale-[.98]'
export const primary = `${button} bg-brand text-on-brand hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50`
export const outline = `${button} border border-line text-ink hover:bg-panel disabled:cursor-not-allowed disabled:opacity-50`
/**
 * One design for every form control (text, email, search, date, select, textarea): same height (44px, the touch minimum),
 * radius, border, padding and type. 16px type stops iOS Safari from zooming the page when a field is focused.
 * Selects add a chevron through SelectControl in form-fields.tsx; the admin's `fieldClass` is built from this too.
 */
export const controlClass = 'block min-h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[16px] leading-6 text-ink placeholder:text-muted/70 transition-colors focus:border-ink focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-danger'
export const inputClass = controlClass
export const selectClass = `${controlClass} cursor-pointer appearance-none pr-10`
export const textareaClass = `${controlClass} min-h-24 resize-y py-2.5`
/** Checkboxes and radios: one size and accent; the 44px tap row comes from the wrapping label. */
export const checkClass = 'size-5 shrink-0 accent-ink'
/** Top-level page heading: smaller on phones so it never dominates the screen. */
export const heading = 'font-editorial text-[1.75rem] leading-[1.08] sm:text-5xl lg:text-6xl'

/** "BELLUXE STUDIOS · Edition 01": pieces that share a name differ only by their edition, so show it wherever products are listed or chosen. */
export const productTitle = (p: { name: string; reference?: string | null }): string => (/^edition\b/i.test(p.reference ?? '') ? `${p.name} · ${p.reference}` : p.name)

/** `plural(1, 'piece')` -> "1 piece"; `plural(2, 'piece')` -> "2 pieces"; `plural(2, 'category', 'categories')`. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** Edge fade for horizontally scrolling chip rows and rails on phones (styles.css): a visible cue that there is more. */
export const fadeX = 'fade-x'

/** Labels and buttons are uppercase display type site-wide; use this for sentence-case body copy inside them. */
export const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
