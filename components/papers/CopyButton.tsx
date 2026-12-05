'use client'

import { useEffect, useRef, useState } from 'react'

import p from './paper.module.css'

/** A text control that copies a string. It says "Copied" for a short time. */
export default function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1600)
    } catch {
      // The clipboard is not available. The text stays on the page to select.
    }
  }

  return (
    <button type="button" className={p.copy} onClick={copy} aria-live="polite">
      {copied ? 'Copied' : label}
    </button>
  )
}
