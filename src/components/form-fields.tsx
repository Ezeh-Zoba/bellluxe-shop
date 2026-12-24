'use client'

// Form primitives shared by the auth, account and checkout screens: labelled inputs with inline,
// accessible errors (aria-invalid + aria-describedby + role="alert").
import { useEffect, useId, useState, type ChangeEvent, type ReactNode, type RefObject } from 'react'
import { checkClass, inputClass, plain, selectClass, textareaClass } from './ui'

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
  // content-start: when a taller neighbour in the same grid row (one with a hint or an error) stretches this cell, the spare
  // height goes below the field instead of being spread between the label and the input, so inputs in a row always line up.
  return <div className="grid min-w-0 content-start gap-1.5">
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
  return <div className="grid min-w-0 content-start gap-1.5">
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

export type SelectOption = string | { value: string; label: string }

/** A bare native select with the shared control box and one chevron. `pill` is the rounded toolbar variant (same height). */
export function SelectControl({ id, name, autoComplete, value, defaultValue, onChange, invalid, describedBy, label, pill, className = '', children }: {
  id?: string; name?: string; autoComplete?: string; value?: string; defaultValue?: string; onChange?: (e: ChangeEvent<HTMLSelectElement>) => void
  invalid?: boolean; describedBy?: string; label?: string; pill?: boolean; className?: string; children: ReactNode
}) {
  return <div className={`relative ${className}`}>
    <select id={id} name={name} autoComplete={autoComplete} aria-label={label} {...(value !== undefined ? { value } : { defaultValue })} onChange={onChange}
      aria-invalid={invalid ? true : undefined} aria-describedby={describedBy} className={`${selectClass} ${pill ? 'rounded-full pl-4' : ''}`}>{children}</select>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"><path d="M6 9l6 6 6-6" /></svg>
  </div>
}

/** Native select with the same label, box and message slots as TextField, plus one chevron so every dropdown looks alike. */
export function SelectField({ name, label, options, placeholder, autoComplete, optional, defaultValue, value, onChange, error, hint }: {
  name?: string; label: string; options: SelectOption[]
  /** Adds a leading empty option with this text. */
  placeholder?: string
  autoComplete?: string; optional?: boolean
  defaultValue?: string; value?: string; onChange?: (e: ChangeEvent<HTMLSelectElement>) => void
  error?: string; hint?: ReactNode
}) {
  const id = useId()
  return <div className="grid min-w-0 content-start gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}{optional && <span className="ml-1.5 text-xs text-muted" style={plain}>optional</span>}</label>
    <SelectControl id={id} name={name} autoComplete={autoComplete} value={value} defaultValue={value === undefined ? defaultValue : undefined} onChange={onChange} invalid={Boolean(error)} describedBy={describedBy(id, error, hint)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(o => { const v = typeof o === 'string' ? o : o.value; return <option key={v} value={v}>{typeof o === 'string' ? o : o.label}</option> })}
    </SelectControl>
    <Messages id={id} error={error} hint={hint} />
  </div>
}

/** Multi-line text with the same label, box and message slots as TextField. */
export function TextAreaField({ name, label, rows = 4, maxLength, placeholder, optional, error, hint, defaultValue, value, onChange }: {
  name: string; label: string; rows?: number; maxLength?: number; placeholder?: string; optional?: boolean; error?: string; hint?: ReactNode
  defaultValue?: string; value?: string; onChange?: (e: ChangeEvent<HTMLTextAreaElement>) => void
}) {
  const id = useId()
  return <div className="grid min-w-0 content-start gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}{optional && <span className="ml-1.5 text-xs text-muted" style={plain}>optional</span>}</label>
    <textarea id={id} name={name} rows={rows} maxLength={maxLength} placeholder={placeholder} {...(value !== undefined ? { value, onChange } : { defaultValue })}
      aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} className={textareaClass} />
    <Messages id={id} error={error} hint={hint} />
  </div>
}

/** Checkbox row: the whole row is a 44px tap target. */
export function CheckField({ name, label, hint, checked, onChange, defaultChecked }: { name?: string; label: ReactNode; hint?: ReactNode; checked?: boolean; defaultChecked?: boolean; onChange?: (e: ChangeEvent<HTMLInputElement>) => void }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm" style={plain}>
    <input type="checkbox" name={name} {...(checked !== undefined ? { checked, onChange } : { defaultChecked, onChange })} className={`mt-0.5 ${checkClass}`} />
    <span>{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
  </label>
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
