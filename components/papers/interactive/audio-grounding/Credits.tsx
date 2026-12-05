import p from '@/components/papers/paper.module.css'

import { scorer } from './data'

/** Where the audio and the numbers of the first figure come from. */
export default function Credits() {
  return (
    <p className={p.ack}>
      <b>Data on this page</b>
      The audio and the transcripts in Fig. 1 come from{' '}
      <a href="https://huggingface.co/datasets/google/fleurs" target="_blank" rel="noreferrer">
        FLEURS
      </a>{' '}
      (Conneau et al., 2022), license CC BY 4.0. I scored the clips with {scorer.model} at revision {scorer.revision},
      with the scoring code of the paper. The charts use the result files of the paper.
    </p>
  )
}
