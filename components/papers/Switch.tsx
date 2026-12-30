'use client'

import { useRef } from 'react'

import s from './switch.module.css'

export type SwitchOption<T extends string> = { id: T; label: string; mark?: string }

/**
 * A row of text choices where one choice is active. It follows the radio
 * group pattern: Tab moves to the group, and the arrow keys change the choice.
 */
export default function Switch<T extends string>({
  label,
  options,
  value,
  onChange,
  stacked = false,
}: {
  label: string
  options: SwitchOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Show the choices as a list, one below the other. */
  stacked?: boolean
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % options.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = options.length - 1
    else return
    event.preventDefault()
    onChange(options[next].id)
    buttons.current[next]?.focus()
  }

  return (
    <div className={`${s.group} ${stacked ? s.stacked : ''}`} role="radiogroup" aria-label={label} data-no-ripple>
      <span className={s.label} aria-hidden>
        {label}
      </span>
      <div className={s.options}>
        {options.map((option, index) => {
          const checked = option.id === value
          return (
            <button
              key={option.id}
              ref={(element) => {
                buttons.current[index] = element
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              className={s.option}
              onClick={() => onChange(option.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {option.mark ? <span className={s.mark}>{option.mark}</span> : null}
              <span className={s.text}>{option.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
