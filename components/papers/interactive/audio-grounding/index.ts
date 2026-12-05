import type { InteractivePaper } from '../registry'
import Credits from './Credits'
import Essay from './Essay'
import HeaderFigure from './HeaderFigure'

const page: InteractivePaper = {
  Essay,
  HeaderFigure,
  Credits,
  contents: [
    { id: 'swap', label: 'Swap the audio' },
    { id: 'scores', label: 'The scores' },
    { id: 'results', label: 'Results' },
    { id: 'controls', label: 'Controls' },
    { id: 'less', label: 'Less data' },
    { id: 'questions', label: 'Three questions' },
  ],
}

export default page
