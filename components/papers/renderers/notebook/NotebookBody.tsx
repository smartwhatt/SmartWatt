import 'katex/dist/katex.min.css'

import site from '@/components/site/site.module.css'
import type { Paper, PaperFile } from '@/lib/papers'
import { formatBytes, readPaperFile } from '@/lib/papers/files'

import r from '../renderers.module.css'
import { highlight } from './highlight'
import { renderMarkdown, renderMath, sanitize } from './markdown'
import n from './notebook.module.css'
import { parseNotebook, type Notebook, type NotebookCell, type NotebookOutput } from './parse'

function Output({ output }: { output: NotebookOutput }) {
  switch (output.kind) {
    case 'image':
      return (
        <span className={n.frame}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={n.image} src={output.src} alt={output.alt || 'Figure from the notebook'} loading="lazy" />
        </span>
      )
    case 'html':
      return <div className={`${r.rich} ${n.html}`} dangerouslySetInnerHTML={{ __html: sanitize(output.html) }} />
    case 'markdown':
      return <div className={r.rich} dangerouslySetInnerHTML={{ __html: renderMarkdown(output.text) }} />
    case 'latex':
      return (
        <div
          className={n.math}
          dangerouslySetInnerHTML={{ __html: renderMath(output.tex.replace(/^\s*\$\$?|\$\$?\s*$/g, ''), true) }}
        />
      )
    case 'error':
      return (
        <pre className={`${n.stream} ${n.error}`}>
          <code>{output.text}</code>
        </pre>
      )
    case 'live':
      return <p className={n.note}>This output needs a live notebook. Download the notebook to see it.</p>
    default:
      return (
        <pre className={n.stream}>
          <code>{output.text}</code>
        </pre>
      )
  }
}

async function Cell({ cell, language }: { cell: NotebookCell; language: string }) {
  if (cell.kind === 'markdown') {
    return (
      <div
        className={`${r.rich} ${n.text}`}
        dangerouslySetInnerHTML={{ __html: renderMarkdown(cell.source, cell.attachments) }}
      />
    )
  }

  const code = cell.hideInput ? '' : await highlight(cell.source, language)

  return (
    <div className={n.cell}>
      <span className={n.count} aria-hidden>
        {cell.count === null ? '' : `[${cell.count}]`}
      </span>
      <div className={n.cellBody}>
        {code ? <div className={n.code} dangerouslySetInnerHTML={{ __html: code }} /> : null}
        {cell.outputs.length ? (
          <div className={n.outputs}>
            {cell.outputs.map((output, index) => (
              <Output key={index} output={output} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/**
 * A Jupyter notebook as a static page. The server does all the work: the
 * browser gets HTML and CSS only.
 */
export default async function NotebookBody({ paper, file }: { paper: Paper; file: PaperFile }) {
  let notebook: Notebook | null = null
  let problem = ''
  try {
    notebook = parseNotebook(await readPaperFile(file))
  } catch (error) {
    problem = error instanceof Error ? error.message : 'The notebook did not load.'
    console.error(`Could not render the notebook of "${paper.slug}".`, error)
  }

  return (
    <section className={site.section} id="body" data-reveal>
      <span className={site.sectionRule} aria-hidden />
      <div className={n.head}>
        <h2>Notebook</h2>
        <div className={site.links}>
          <a href={file.url} target="_blank" rel="noreferrer" download>
            Download the notebook{' '}
            <span className={site.arrowDown} aria-hidden>
              ↓
            </span>
          </a>
        </div>
      </div>

      {notebook ? (
        <>
          <p className={n.meta}>
            {[notebook.language, `${notebook.cells.length} cells`, formatBytes(file.filesize)].filter(Boolean).join(' · ')}
          </p>
          <div className={n.cells}>
            {notebook.cells.map((cell, index) => (
              <Cell key={index} cell={cell} language={notebook.language} />
            ))}
          </div>
        </>
      ) : (
        <p className={n.note}>The notebook does not show on this page. {problem} You can download the file.</p>
      )}
    </section>
  )
}
