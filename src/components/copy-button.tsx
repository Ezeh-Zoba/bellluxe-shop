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

export default function CopyButton({ value, label = 'Copy', copiedLabel = 'Copied', className = '', ariaLabel }: { value: string; label?: string; copiedLabel?: string; className?: string; ariaLabel?: string }) {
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
    <button type="button" onClick={copy} aria-label={ariaLabel} className={className}>{state === 'copied' ? copiedLabel : state === 'failed' ? 'Press Ctrl+C' : label}</button>
    <span role="status" aria-live="polite" className="sr-only">{state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed. Select the text and copy it manually.' : ''}</span>
  </>
}
