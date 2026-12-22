// Shape returned by every storefront server action used with useActionState.
// Serializable on purpose: it crosses the server/client boundary.

export type FormState = {
  ok?: boolean
  /** Page-level success text (profile saved, link sent, ...). */
  message?: string
  /** Page-level failure text (wrong password, service error, ...). */
  error?: string
  /** Inline errors keyed by input name. */
  fieldErrors?: Record<string, string>
  /** Echo of submitted values (never passwords) so inputs survive the post-action form reset. */
  values?: Record<string, string>
  /** forgot-password: request accepted. */
  sent?: boolean
} | null
