'use client'

import { useEffect, useRef, useState } from 'react'

import p from './paper.module.css'

type State = 'idle' | 'copied' | 'failed'

/**
 * A text control that copies a string. It says "Copied" for a short time.
 * When the browser blocks the clipboard, it says so, because the text stays
 * on the page and the reader can select it.
 */
export default function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<State>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const show = (next: State, time: number) => {
    setState(next)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), time)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      show('copied', 1600)
    } catch {
      // The message stays longer, because it tells the reader what to do.
      show('failed', 6000)
    }
  }

  return (
    <button type="button" className={p.copy} onClick={copy} aria-live="polite" data-state={state}>
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy did not work. Select the text and copy it.' : label}
    </button>
  )
}
