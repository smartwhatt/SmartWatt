/** Small helpers for the hand-built charts on paper pages. */

export type Domain = [number, number]

/** Position of a value in a domain, as a percentage from 0 to 100. */
export function percent(value: number, [min, max]: Domain) {
  if (max === min) return 0
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
}

/** A domain that holds all the values and ends on a multiple of `step`. */
export function niceDomain(values: number[], step: number, pad = 0): Domain {
  const min = Math.min(...values) - pad
  const max = Math.max(...values) + pad
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step]
}

/** Tick values from the start to the end of a domain. */
export function ticks([min, max]: Domain, step: number) {
  const list: number[] = []
  // Count in whole steps, so 0.1 + 0.2 does not give 0.30000000000000004.
  const count = Math.round((max - min) / step)
  for (let index = 0; index <= count; index += 1) list.push(Number((min + index * step).toFixed(6)))
  return list
}

export function fixed(value: number, digits = 2) {
  return value.toFixed(digits)
}

/** A signed number with a true minus sign: "−3.64" or "+1.80". */
export function signed(value: number, digits = 2) {
  const text = Math.abs(value).toFixed(digits)
  if (Number(text) === 0) return text
  return `${value < 0 ? '−' : '+'}${text}`
}

/**
 * Distance between the centres of two equal circles (radius 1) whose
 * intersection over union equals `jaccard`. For a Venn figure that is true
 * to the number.
 */
export function vennDistance(jaccard: number) {
  const overlap = (d: number) => {
    const lens = 2 * Math.acos(d / 2) - (d / 2) * Math.sqrt(4 - d * d)
    return lens / (2 * Math.PI - lens)
  }
  let low = 0
  let high = 2
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2
    if (overlap(middle) > jaccard) low = middle
    else high = middle
  }
  return (low + high) / 2
}
