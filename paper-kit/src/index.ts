/**
 * What a paper page can import from `@paper-kit`.
 *
 * This file loads in the build and in the browser. Keep `react-dom/server`
 * and `react-dom/client` out of it. Math is in `@paper-kit/math`, because it
 * brings the KaTeX stylesheet and fonts.
 */
export { ticks, niceDomain, percent, fixed, signed, vennDistance, type Domain } from '../../lib/papers/chart'
export { Prose, Section } from './components/Section'
export { default as Switch, type SwitchOption } from '../../components/papers/Switch'
export { island, type Island } from './island'
export { asset, definePaper, paper, site, type PaperPage } from './page'
