'use client'

// Form primitives shared by the auth, account and checkout screens: labelled inputs with inline,
// accessible errors (aria-invalid + aria-describedby + role="alert").
import { useEffect, useId, useState, type ChangeEvent, type ReactNode, type RefObject } from 'react'
import { inputClass, plain } from './ui'

type InputProps = {
  name: string
  label: string
  type?: string
  autoComplete?: string
  inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'url'
  autoCapitalize?: 'none' | 'sentences' | 'words'
  spellCheck?: boolean
  placeholder?: string
  maxLength?: number
  list?: string
  optional?: boolean
  readOnly?: boolean
  error?: string
  hint?: ReactNode
  /** Uncontrolled initial value (echoed back by server actions after an error). */
  defaultValue?: string
  /** Controlled mode. */
  value?: string
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  const ids = [error ? `${id}-error` : '', hint && !error ? `${id}-hint` : ''].filter(Boolean).join(' ')
  return ids || undefined
}

function Messages({ id, error, hint }: { id: string; error?: string; hint?: ReactNode }) {
  return <>
    {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
    {error && <p id={`${id}-error`} role="alert" className="text-sm text-danger" style={plain}>{error}</p>}
  </>
}

export function TextField({ name, label, type = 'text', autoComplete, inputMode, autoCapitalize, spellCheck, placeholder, maxLength, list, optional, readOnly, error, hint, defaultValue, value, onChange }: InputProps) {
  const id = useId()
  return <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}{optional && <span className="ml-1.5 text-xs text-muted" style={plain}>optional</span>}</label>
    <input
      id={id}
      name={name}
      type={type}
      autoComplete={autoComplete}
      inputMode={inputMode}
      autoCapitalize={autoCapitalize ?? (type === 'email' ? 'none' : undefined)}
      spellCheck={spellCheck ?? (type === 'email' ? false : undefined)}
      placeholder={placeholder}
      maxLength={maxLength}
      list={list}
      readOnly={readOnly}
      {...(value !== undefined ? { value, onChange } : { defaultValue })}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={inputClass}
    />
    <Messages id={id} error={error} hint={hint} />
  </div>
}

export function PasswordField({ name, label, autoComplete, error, hint }: Pick<InputProps, 'name' | 'label' | 'autoComplete' | 'error' | 'hint'>) {
  const id = useId()
  const [show, setShow] = useState(false)
  return <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}</label>
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        maxLength={128}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={`${inputClass} pr-16`}
      />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-0 top-0 grid min-h-11 min-w-14 place-items-center rounded-r-xl px-3 text-xs text-muted hover:text-ink">{show ? 'Hide' : 'Show'}</button>
    </div>
    <Messages id={id} error={error} hint={hint} />
  </div>
}

export function SelectField({ name, label, options, defaultValue, value, onChange, error }: { name: string; label: string; options: string[]; defaultValue?: string; value?: string; onChange?: (e: ChangeEvent<HTMLSelectElement>) => void; error?: string }) {
  const id = useId()
  return <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}</label>
    <select
      id={id}
      name={name}
      {...(value !== undefined ? { value, onChange } : { defaultValue })}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error)}
      className={inputClass}>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
    <Messages id={id} error={error} />
  </div>
}

export function FormNotice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const tone = kind === 'error' ? 'border-danger/40 bg-danger/10 text-danger' : kind === 'success' ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-panel text-muted'
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${tone}`} style={plain}>{children}</div>
}

/** Moves focus to the first invalid field whenever `trigger` (e.g. the action state) changes. */
export function useFocusFirstInvalid(form: RefObject<HTMLFormElement | null>, trigger: unknown) {
  useEffect(() => {
    if (!trigger) return
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [form, trigger])
}
