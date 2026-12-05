import { Noto_Serif_Thai } from 'next/font/google'

import site from '@/components/site/site.module.css'
import { fixed, signed, vennDistance } from '@/lib/papers/chart'

import { arm, arms, clipPools, clips, contrasts, overlap, phrases, pools, study } from './data'
import Equation from './Equation'
import e from './essay.module.css'
import ForestFigure from './ForestFigure'
import LessFigure from './LessFigure'
import ResultsFigure from './ResultsFigure'
import SwapFigure from './SwapFigure'

// Thai transcripts in the first figure. The Latin text stays in Source Serif 4.
const thai = Noto_Serif_Thai({ subsets: ['thai'], weight: ['400', '500'], variable: '--font-thai', display: 'swap' })

function Section({ id, mark, title, children }: { id: string; mark: string; title: string; children: React.ReactNode }) {
  return (
    <section className={site.section} id={id} data-reveal>
      <span className={site.sectionRule} aria-hidden />
      <span className={`${site.eyebrow} ${site.eyebrowAccent}`}>{mark}</span>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** Two circles whose shared area is true to the overlap value. */
function Venn({ value, left, right, children }: { value: number; left: string; right: string; children: React.ReactNode }) {
  const radius = 36
  const distance = vennDistance(value) * radius
  const centre = 66
  return (
    <figure className={e.venn}>
      <svg viewBox="0 0 132 76" role="img" aria-label={`Two selections that share ${fixed(value, 3)} of their clips`}>
        <circle cx={centre - distance / 2} cy="38" r={radius} stroke="var(--ink)" />
        <circle cx={centre + distance / 2} cy="38" r={radius} stroke="var(--accent)" />
      </svg>
      <figcaption>
        <span className={e.vennNum} style={{ fontFamily: 'var(--font-source-serif), Georgia, serif', color: 'var(--ink)' }}>
          {fixed(value, 3)}
        </span>
        <span>
          {left} and <em>{right}</em>
        </span>
        <span>{children}</span>
      </figcaption>
    </figure>
  )
}

const STEPS = [
  {
    title: 'Pool',
    text: '100 h of GigaSpeech2 for Thai and for Indonesian. 19.62 h of Common Voice Thai.',
  },
  {
    title: 'Score',
    text: 'Frozen Whisper-small computes L, Z, and B for each clip. I compute the scores one time.',
  },
  {
    title: 'Select',
    text: 'A selector keeps 20 h, or 10 h for Common Voice. The full-pool arm keeps all the clips.',
  },
  {
    title: 'Train',
    text: 'Each run fine-tunes Whisper-small for 2,400 updates. The seeds are 42, 43, and 44.',
  },
  {
    title: 'Test',
    text: 'Character error rate on the test set. The study has 69 runs.',
  },
]

/** The body of the page: six sections in the order of the talk. */
export default function Essay() {
  const named = clips.find((clip) => clip.id === 'th-3')
  const plain = clips.find((clip) => clip.id === 'th-4')
  const phrase = phrases[0]

  const th = {
    ratio: arm('th|legacy_ratio|global'),
    gain: arm('th|matched_gain|global'),
    random: arm('th|random|global'),
    lowCe: arm('th|audio_ce|global'),
    negCe: arm('th|negative_ce|global'),
    zeroGain: arm('th|zero_feature_gain|global'),
    full: arm('th|all|global'),
  }
  const id = {
    gain: arm('id|matched_gain|global'),
    gainS: arm('id|matched_gain|stratified'),
    ratio: arm('id|legacy_ratio|global'),
    lowCe: arm('id|audio_ce|global'),
    full: arm('id|all|global'),
  }
  const cv = {
    full: arm('cv26|all|global'),
    gainS: arm('cv26|matched_gain|stratified'),
    random: arm('cv26|random|global'),
  }

  const negatives = contrasts.find((contrast) => contrast.id === 'th|gain_G vs zerogain_G')
  const diffs = negatives ? negatives.seeds.map((seed) => signed(seed.cer.diff)) : []

  return (
    <div className={`${e.essay} ${thai.variable}`}>
      <Section id="swap" mark="1 · The idea" title="An easy transcript may get little support from the audio">
        <div className={site.prose}>
          <p>
            A pretrained speech model gives each training clip a loss. A low loss tells me that the model finds the
            transcript easy. It does not tell me why. The audio can make the words clear. Or the words are common, and
            the model can guess them with no help from the audio.
          </p>
          <p>
            So I ask a second question for each clip. How much does the loss change when the model receives{' '}
            <em>different audio</em> for the same transcript? Select a clip, then change the audio.
          </p>
        </div>

        <SwapFigure clips={clips} pools={clipPools} />
        <p className={e.caption}>
          <b>Fig. 1</b>
          Six clips from FLEURS, scored with the frozen Whisper-small model of the paper. Each stem is the loss of one
          text unit, in nats. L, Z, and B are means for each token. The line below each number shows the 10th to 90th
          percentile and the median for the FLEURS clips of that language, and the dot is this clip. These clips are
          examples for this page. They are not in the training pools of the paper.
        </p>

        <div className={`${site.prose} ${e.after}`}>
          {named && plain ? (
            <p>
              Compare clips 3 and 4. With their own audio, the loss is almost the same: {fixed(named.scores.L)} and{' '}
              {fixed(plain.scores.L)}. The gain is {fixed(named.scores.G)} for clip 3 and {fixed(plain.scores.G)} for
              clip 4. Clip 3 has two names, CEP and Martelly. The model cannot guess a name from the text before it.
            </p>
          ) : null}
          <p>
            Zero features are not silence. Every value of the log-Mel input is zero. A silent recording gives different
            values.
          </p>
        </div>

        {phrase ? (
          <p className={e.note}>
            A common phrase is cheap with no audio. With zero features, “{phrase.text}” has a loss of{' '}
            <i>{fixed(phrase.Z)}</i> nats for each token. The English sentences from FLEURS have a median of{' '}
            <i>{fixed(clipPools.en.Z.median)}</i>. I computed this number for this page. It is not in the paper.
          </p>
        ) : null}
      </Section>

      <Section id="scores" mark="2 · Method" title="Three loss values from one frozen model">
        <div className={e.method}>
          <div>
            <div className={site.prose}>
              <p>
                The scorer is Whisper-small. Its weights do not change. For each clip, it computes the mean loss of the
                transcript tokens under three audio inputs. The transcript and the token mask stay the same.
              </p>
            </div>
            <dl className={e.defs}>
              <div>
                <dt>L</dt>
                <dd>The loss with the clip’s own audio.</dd>
              </div>
              <div>
                <dt>Z</dt>
                <dd>The loss with zero features: a log-Mel input where every value is zero.</dd>
              </div>
              <div>
                <dt>B</dt>
                <dd>The mean loss with two unrelated clips of the same language and a similar duration.</dd>
              </div>
            </dl>
          </div>

          <div>
            <Equation
              label="(1)"
              tex={String.raw`\mathrm{CE}_i(a) = -\frac{1}{|\mathcal{T}_i|}\sum_{t\in\mathcal{T}_i}\log p_\theta\!\left(x_{it}\mid x_{i,<t},\,a,\,c\right)`}
            />
            <Equation label="(2)" tex={String.raw`R_i = \frac{L_i}{Z_i+\epsilon},\qquad \epsilon = 10^{-8}`} />
            <Equation
              label="(3)"
              tex={String.raw`B_i = \frac{1}{M}\sum_{m=1}^{M}\mathrm{CE}_i\!\left(a^{-}_{im}\right),\qquad G_i = B_i - L_i`}
            />
            <p className={e.axisTitle}>
              The ratio R is better when it is small. The gain G is better when it is large. The study uses M = 2.
            </p>
          </div>
        </div>

        <ol className={e.steps}>
          {STEPS.map((step, index) => (
            <li key={step.title} style={{ '--n': index } as React.CSSProperties}>
              <b>{String(index + 1).padStart(2, '0')}</b>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
        <p className={e.caption}>
          <b>Fig. 2</b>
          The protocol. Each run has the same number of updates. A smaller subset does not get less training. The model
          sees each clip more times.
        </p>

        <div className={`${site.prose} ${e.after}`}>
          <p>
            These scores measure how much the audio supports the text, for this model. They do not tell me if a
            transcript is correct. They also do not tell me if a clip improves the model. Only the training runs can
            show that.
          </p>
        </div>
      </Section>

      <Section id="results" mark="3 · Results" title="The best score depends on the corpus">
        <div className={site.prose}>
          <p>
            Each row is one way to select the training clips. The three dots are the three training seeds. The tick is
            the mean, and the line shows one standard deviation to each side.
          </p>
        </div>

        <ResultsFigure arms={arms} pools={pools} />
        <p className={e.caption}>
          <b>Fig. 3</b>
          Test error for all {study.runs} runs, {study.updates.toLocaleString('en-US')} updates each. Moss marks the two
          scores that the study tests. (S) marks a selection that keeps the duration and loss strata of the pool. The
          dashed lines show random selection and the full pool.
        </p>

        <div className={`${site.prose} ${e.after}`}>
          <p>
            <em>Thai.</em> The zero-feature ratio has the lowest mean, {fixed(th.ratio.cer.mean)}%. Matched gain gets{' '}
            {fixed(th.gain.cer.mean)}%. Random selection gets {fixed(th.random.cer.mean)}%, and low loss gets{' '}
            {fixed(th.lowCe.cer.mean)}%. Low loss is the worst selector here.
          </p>
          <p>
            <em>Indonesian.</em> Matched gain gets {fixed(id.gain.cer.mean)}%. The ratio gets {fixed(id.ratio.cer.mean)}
            %, and low loss gets {fixed(id.lowCe.cer.mean)}%. Stratified gain gets {fixed(id.gainS.cer.mean)}%, but the
            development set shares audio with the training pool. That limits what this number shows.
          </p>
          <p>
            <em>Common Voice.</em> The full pool wins with {fixed(cv.full.cer.mean)}%. The best 10 h subset gets{' '}
            {fixed(cv.gainS.cer.mean)}%.
          </p>
        </div>
      </Section>

      <Section id="controls" mark="4 · Controls" title="Which part of the gain score does the work?">
        <div className={site.prose}>
          <p>
            Gain has two parts: the loss with unrelated audio, B, and the loss with own audio, L. Two more Thai arms
            test each part. <em>Negative CE</em> ranks the clips by B alone. <em>Zero-feature gain</em> uses Z in the
            place of B.
          </p>
        </div>

        <ForestFigure contrasts={contrasts} />
        <p className={e.caption}>
          <b>Fig. 4</b>
          Each row is one training seed. The dot is the difference in character error rate. The line is the 95%
          interval from 2,000 paired bootstrap resamples of recording clusters. A filled moss dot marks an interval
          that excludes zero.
        </p>

        <div className={`${site.prose} ${e.after}`}>
          <p>
            Matched gain gets {fixed(th.gain.cer.mean)}%, and negative CE alone gets {fixed(th.negCe.cer.mean)}%. All
            three intervals exclude zero. The subtraction of L does real work in this protocol.
          </p>
          <p>
            Zero-feature gain gets {fixed(th.zeroGain.cer.mean)}%. Matched gain differs by {diffs.join(', ')} points
            across the seeds, and each interval includes zero. These runs do not show that real unrelated audio is
            better than zero features. They also do not show that the two are equal.
          </p>
        </div>

        <div className={e.venns}>
          <Venn value={overlap('th', 'matched_gain', 'legacy_ratio')} left="Zero-feature ratio" right="matched gain">
            Thai. The two best selectors have close test error, but they select different clips.
          </Venn>
          <Venn value={overlap('th', 'matched_gain', 'zero_feature_gain')} left="Zero-feature gain" right="matched gain">
            Thai. These two share most clips. A similar mean still needs its own equivalence test.
          </Venn>
        </div>
        <p className={e.caption}>
          <b>Fig. 5</b>
          Overlap of the selected clips: the size of the intersection divided by the size of the union. For Indonesian,
          the overlap of ratio and gain is {fixed(overlap('id', 'matched_gain', 'legacy_ratio'), 3)}.
        </p>
      </Section>

      <Section id="less" mark="5 · Data budget" title="Less data can win, until it does not">
        <div className={site.prose}>
          <p>
            On the two GigaSpeech2 pools, 20 h of selected speech beats the full 100 h at the same number of updates.
            On Common Voice Thai, the full 19.62 h beats each 10 h subset.
          </p>
        </div>

        <LessFigure
          rows={[
            { pool: pools.th, full: th.full, subset: th.ratio },
            { pool: pools.id, full: id.full, subset: id.gain },
            { pool: pools.cv26, full: cv.full, subset: cv.gainS },
          ]}
        />
        <p className={e.caption}>
          <b>Fig. 6</b>
          One selected subset against the full pool for each corpus. Thai and Common Voice show the subset with the
          lowest error. Indonesian shows matched gain. Stratified gain is lower there, at{' '}
          {fixed(id.gainS.cer.mean)}%, but its development set shares audio with the training pool, so the figure
          does not use it.
        </p>

        <div className={`${site.prose} ${e.after}`}>
          <p>
            GigaSpeech2 has automatic transcripts. Common Voice has read speech with human transcripts. That difference
            is one possible cause, but the study does not isolate it. The corpora also differ in speaking style, pool
            size, and vocabulary.
          </p>
          <p>
            The result holds for this update budget. It does not show that a subset beats a full pool that trains for a
            longer time.
          </p>
        </div>
      </Section>

      <Section id="questions" mark="6 · Reading" title="Three questions, not one score">
        <div className={site.prose}>
          <p>
            “Data quality” hides three different questions. The scores answer the first one. The training runs answer
            the third one for one protocol. The study does not answer the second one.
          </p>
        </div>

        <div className={e.questions}>
          <div>
            <span>Grounding</span>
            <h3>Does the audio support the text?</h3>
            <p>The ratio and the gain measure this for one model. A grounded clip can still repeat what the model knows.</p>
            <small>Measured by the scores</small>
          </div>
          <div>
            <span>Reliability</span>
            <h3>Is the transcript correct?</h3>
            <p>A high loss can come from a wrong transcript or from valid speech that is difficult. The scores cannot tell these apart.</p>
            <small>Not measured. It needs human review of the transcripts.</small>
          </div>
          <div>
            <span>Utility</span>
            <h3>Does the clip improve the model?</h3>
            <p>Only fine-tuning shows this, and only for the protocol of the run: 2,400 updates, one model, three seeds.</p>
            <small>Measured by the {study.runs} training runs</small>
          </div>
        </div>

        <details className={e.more}>
          <summary aria-label="Limits of the study">Limits of the study</summary>
          <ul>
            <li>One model is the scorer and the student: Whisper-small.</li>
            <li>Each corpus has one candidate pool, one selection for each arm, and three training seeds.</li>
            <li>The Thai test set has 32 recording clusters. That limits the independent sample size.</li>
            <li>
              398 of the 1,000 Indonesian development clips share audio with the training pool. This can change which
              checkpoint a run exports.
            </li>
            <li>The later arms used test sets that the first runs had examined. Those comparisons are exploratory.</li>
            <li>The transfer results on FLEURS and Common Voice are provisional. This page does not show them.</li>
            <li>The runtime values cover training only. The study makes no claim about total compute cost.</li>
          </ul>
        </details>
      </Section>
    </div>
  )
}
