/**
 * The record for the first interactive paper. The seed route writes it to the
 * CMS one time. After that, the CMS owns the record: edit it in the admin panel.
 *
 * The text comes from the IEEE PDFExpress build of the paper.
 */

const CHULA = 'International School of Engineering, Chulalongkorn University, Bangkok, Thailand'
const KMITL =
  'Department of Computer Science, School of Science, King Mongkut’s Institute of Technology Ladkrabang, Bangkok, Thailand'
const NECTEC = 'National Electronics and Computer Technology Center, Thailand'
const RMUTL = 'Rajamangala University of Technology Lanna, Thailand'
const AIAT = 'Artificial Intelligence Association of Thailand, Pathum Thani, Thailand'

export const AUDIO_GROUNDING = {
  slug: 'audio-grounding',
  status: 'published' as const,
  featured: true,
  order: 0,
  title: 'When Does Audio Grounding Help? A Fixed-Update Study of Speech Data Selection',
  displayTitle: 'When Does [Audio Grounding] Help?\nA Fixed-Update Study of Speech Data Selection',
  year: '2026',
  venue: 'iSAI-NLP 2026',
  venueFull:
    'The 21st International Joint Symposium on Artificial Intelligence and Natural Language Processing (iSAI-NLP 2026)',
  // The symposium ran from 19 to 21 November 2026. The record keeps the first day.
  publishedAt: '2026-11-19T00:00:00.000Z',
  summary:
    'A low loss does not show that the audio supports the transcript. I score each clip with its own audio, with zero features, and with unrelated audio. Then 69 training runs test which score selects better data.',
  abstract:
    'Selecting transcribed speech requires distinctions among transcript predictability, acoustic support, and downstream training value. We study these properties in 69 Whisper-small fine-tuning runs on Thai and Indonesian speech. All runs use 2,400 optimizer updates. We compare cross-entropy (CE), a zero-feature loss ratio, and matched-audio gain. Gain subtracts own-audio CE from transcript CE under unrelated, duration-matched audio. Selectors retain 20 hours from 100-hour GigaSpeech2 pools, or 10 of 19.62 hours from Common Voice Thai. In Thai, the ratio has the lowest mean character error rate (CER), 26.47%. Matched gain reaches 27.32%, compared with 30.97% for negative CE alone and 27.52% for zero-feature gain. Paired intervals support subtraction over negative CE alone, but do not show an advantage for matched negatives over zero features. On the filtered Indonesian test set, global gain reaches 11.87%, compared with 13.47% for the ratio and 15.92% for low CE. Stratified gain reaches 11.82%, but development overlap limits interpretation. Common Voice favors the full pool. The results support corpus-dependent selection benefits and distinguish useful score components from claims of universal data quality.',
  keywords:
    'automatic speech recognition, data selection, acoustic grounding, low-budget adaptation, Thai, Indonesian',
  authors: [
    {
      name: 'Smart Wattanapornmongkol',
      url: 'https://orcid.org/0009-0008-1928-7319',
      affiliations: [CHULA, AIAT].join('\n'),
      isMe: true,
      corresponding: false,
    },
    {
      name: 'Phuvis Kerdpramote',
      url: 'https://orcid.org/0009-0001-5345-8037',
      affiliations: [KMITL, AIAT].join('\n'),
      isMe: false,
      corresponding: true,
    },
    {
      name: 'Thepchai Supnithi',
      url: 'https://orcid.org/0000-0003-0173-1908',
      affiliations: [NECTEC, AIAT].join('\n'),
      isMe: false,
      corresponding: true,
    },
    {
      name: 'Nongnuch Ketui',
      url: 'https://orcid.org/0009-0002-6417-6593',
      affiliations: [RMUTL, AIAT].join('\n'),
      isMe: false,
      corresponding: false,
    },
  ],
  copyrightNotice:
    '© 2026 IEEE. Personal use of this material is permitted. Permission from IEEE must be obtained for all other uses, in any current or future media, including reprinting/republishing this material for advertising or promotional purposes, creating new collective works, for resale or redistribution to servers or lists, or reuse of any copyrighted component of this work in other works.',
  acknowledgment:
    'This research has received funding support from the National Science, Research and Innovation Fund (NSRF) via the Program Management Unit for Human Resources & Institutional Development, Research and Innovation [grant number B13T690002-1].',
  bodyType: 'interactive' as const,
  interactiveKey: 'audio-grounding',
}

export const AUDIO_GROUNDING_FILES = {
  pdf: { label: 'Audio Grounding, paper (IEEE PDFExpress build)', name: 'audio-grounding-isai-nlp-2026.pdf' },
  slides: { label: 'Audio Grounding, talk slides', name: 'audio-grounding-slides.pdf', linkLabel: 'Slides (PDF)' },
}
