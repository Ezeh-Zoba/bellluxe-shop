'use client'

// Small "copy to clipboard" button with a polite screen-reader announcement.
import { useEffect, useRef, useState } from 'react'
import { useToast } from './toast'

async function writeClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    // Older browsers / insecure contexts: fall back to a temporary textarea.
    try {
      const area = document.createElement('textarea')
      area.value = value
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

/** `icon` shows a 44px copy icon (a tick after copying) instead of text, for codes and ids that sit on one line. Give it an `ariaLabel`. */
export default function CopyButton({ value, label = 'Copy', copiedLabel = 'Copied', className = '', ariaLabel, icon = false }: { value: string; label?: string; copiedLabel?: string; className?: string; ariaLabel?: string; icon?: boolean }) {
  const toast = useToast()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  async function copy() {
    const ok = await writeClipboard(value)
    setState(ok ? 'copied' : 'failed')
    if (ok) toast.success('Copied.')
    else toast.error('Could not copy. Select the text and copy it manually.')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2000)
  }
  return <>
    {icon
      ? <button type="button" onClick={copy} aria-label={ariaLabel ?? label} title={state === 'copied' ? copiedLabel : label} className={`inline-grid size-11 shrink-0 place-items-center rounded-full transition-colors ${className}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{state === 'copied' ? <path d="m5 12 5 5 9-10" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></>}</svg>
      </button>
      : <button type="button" onClick={copy} aria-label={ariaLabel} className={className}>{state === 'copied' ? copiedLabel : state === 'failed' ? 'Press Ctrl+C' : label}</button>}
    <span role="status" aria-live="polite" className="sr-only">{state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed. Select the text and copy it manually.' : ''}</span>
  </>
}
