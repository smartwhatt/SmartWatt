import { useState } from 'react'

import { island, Switch } from '@paper-kit'

import s from './page.module.css'

/** An example island. Replace it with a real figure. */
function CounterFigure({ start }: { start: number }) {
  const [size, setSize] = useState<'small' | 'large'>('small')
  const value = size === 'small' ? start : start * 10
  return (
    <figure className={s.figure}>
      <Switch
        label="Size"
        options={[
          { id: 'small', label: 'Small' },
          { id: 'large', label: 'Large' },
        ]}
        value={size}
        onChange={setSize}
      />
      <p className={s.value}>{value}</p>
    </figure>
  )
}

export const Counter = island('counter', CounterFigure)
