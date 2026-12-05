import { definePaper, Prose, Section } from '@paper-kit'

import { Counter } from './Counter'
import s from './page.module.css'

/**
 * The page of one paper. The site keeps its own header, abstract, files, and
 * citation. This file gives the body, and optionally a header figure and credits.
 */
function Body() {
  return (
    <div className={s.page}>
      <Section id="idea" mark="1 · The idea" title="One sentence that a reader keeps">
        <Prose>
          <p>Write the first point of the paper here. Keep each paragraph short.</p>
        </Prose>
        <Counter start={3} />
      </Section>
    </div>
  )
}

export default definePaper({
  name: '__NAME__',
  contents: [{ id: 'idea', label: 'The idea' }],
  Body,
})
