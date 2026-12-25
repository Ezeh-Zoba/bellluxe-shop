// The password rules for new accounts and password resets. They mirror the password policy set in Firebase
// (Authentication > Settings > Password policy: require lowercase, numeric and special characters), so the shopper is told
// what is wrong in plain words before Firebase would reject it. If the policy changes in Firebase, change it here too.
// Pure, so the signup form, the server and the mock can all share it.

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

/** Shown under the password box when creating an account. */
export const PASSWORD_HINT = 'At least 8 characters, with a lowercase letter, a number and a special character such as ! @ # or $.'

/** A message the form can show, or null when the password meets the rules. */
export function passwordProblem(password: string): string | null {
  if (password.length > PASSWORD_MAX) return `Use ${PASSWORD_MAX} characters or fewer.`
  const missing: string[] = []
  if (password.length < PASSWORD_MIN) missing.push(`be at least ${PASSWORD_MIN} characters`)
  if (!/[a-z]/.test(password)) missing.push('include a lowercase letter')
  if (!/[0-9]/.test(password)) missing.push('include a number')
  if (!/[^A-Za-z0-9]/.test(password)) missing.push('include a special character such as ! @ # or $')
  if (missing.length === 0) return null
  const last = missing.pop()
  return `Your password must ${missing.length ? `${missing.join(', ')} and ${last}` : last}.`
}
