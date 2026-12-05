import site from '@/components/site/site.module.css'
import type { Paper } from '@/lib/papers'
import { bibtexFor } from '@/lib/papers/bibtex'
import { formatBytes } from '@/lib/papers/files'

import CopyButton from './CopyButton'
import p from './paper.module.css'

function fileNote(mimeType: string, filename: string, bytes: number) {
  const extension = filename.includes('.') ? filename.split('.').pop()!.toUpperCase() : ''
  const kind = mimeType === 'application/pdf' ? 'PDF' : extension
  return [kind, formatBytes(bytes)].filter(Boolean).join(' · ')
}

/**
 * The closing sections of every paper page: the abstract, the files, and the
 * citation. `credits` lets an interactive page name its data sources.
 */
export default function PaperEndMatter({ paper, credits = null }: { paper: Paper; credits?: React.ReactNode }) {
  const paragraphs = paper.abstract
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
  const bibtex = bibtexFor(paper)
  const plain = paper.bodyType === 'none'
  const hasSide = Boolean(paper.pdf || paper.links.length || paper.keywords.length || paper.copyrightNotice || paper.doi)

  return (
    <>
      {paragraphs.length || hasSide ? (
        <section className={site.section} id="abstract" data-reveal={plain ? undefined : true}>
          <span className={site.sectionRule} aria-hidden />
          <h2>Abstract</h2>
          <div className={p.endGrid}>
            <div className={site.prose}>
              {paragraphs.length ? (
                paragraphs.map((paragraph, index) => (
                  <p key={index} className={index === 0 && plain ? p.dropcap : undefined}>
                    {paragraph}
                  </p>
                ))
              ) : (
                <p>This paper has no abstract on this site yet.</p>
              )}
            </div>

            {hasSide ? (
              <aside className={p.endSide}>
                {paper.pdf || paper.links.length || paper.doi ? (
                  <div>
                    <h3>Files and links</h3>
                    <ul className={p.files}>
                      {paper.pdf ? (
                        <li>
                          <a href={paper.pdf.url} target="_blank" rel="noreferrer">
                            Paper <span aria-hidden>↗</span>
                          </a>
                          <small>{fileNote(paper.pdf.mimeType, paper.pdf.filename, paper.pdf.filesize)}</small>
                        </li>
                      ) : null}
                      {paper.links.map((link) => (
                        <li key={link.label}>
                          <a href={link.url} target="_blank" rel="noreferrer">
                            {link.label} <span aria-hidden>↗</span>
                          </a>
                          {link.file ? (
                            <small>{fileNote(link.file.mimeType, link.file.filename, link.file.filesize)}</small>
                          ) : null}
                        </li>
                      ))}
                      {paper.doi ? (
                        <li>
                          <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer">
                            DOI <span aria-hidden>↗</span>
                          </a>
                          <small>{paper.doi}</small>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}

                {paper.keywords.length ? (
                  <div>
                    <h3>Keywords</h3>
                    <p className={p.keywords}>{paper.keywords.join(', ')}</p>
                  </div>
                ) : null}

                {paper.copyrightNotice ? (
                  <div>
                    <h3>Copyright</h3>
                    <p className={p.notice}>{paper.copyrightNotice}</p>
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={site.section} id="cite" data-reveal>
        <span className={site.sectionRule} aria-hidden />
        <div className={p.citeHead}>
          <h2>Cite this paper</h2>
          <CopyButton text={bibtex} label="Copy BibTeX" />
        </div>
        <pre className={p.bibtex}>
          <code>{bibtex}</code>
        </pre>

        {paper.acknowledgment ? (
          <p className={p.ack}>
            <b>Acknowledgment</b>
            {paper.acknowledgment}
          </p>
        ) : null}

        {credits}
      </section>
    </>
  )
}
