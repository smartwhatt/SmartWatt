import './fonts.css'

import type { RepoPaper } from '@/lib/papers/repo'

import Credits from './Credits'
import Essay from './Essay'
import HeaderFigure from './HeaderFigure'

/**
 * When Does Audio Grounding Help? (iSAI-NLP 2026).
 *
 * A scroll essay in the order of the talk. Two figures are client components:
 * the swap figure and the results plot. The rest is static HTML.
 */
const page: RepoPaper = {
  name: 'audio-grounding',
  contents: [
    { id: 'swap', label: 'Swap the audio' },
    { id: 'scores', label: 'The scores' },
    { id: 'results', label: 'Results' },
    { id: 'controls', label: 'Controls' },
    { id: 'less', label: 'Less data' },
    { id: 'questions', label: 'Three questions' },
  ],
  Body: Essay,
  Header: HeaderFigure,
  Credits,
}

export default page
