/** The parts of nbformat 4 that the page shows. */

export type NotebookOutput =
  | { kind: 'stream'; name: string; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'html'; html: string }
  | { kind: 'markdown'; text: string }
  | { kind: 'latex'; tex: string }
  | { kind: 'text'; text: string }
  | { kind: 'live' }

export type NotebookCell =
  | { kind: 'markdown'; source: string; attachments: Record<string, string> }
  | { kind: 'code'; source: string; count: number | null; outputs: NotebookOutput[]; hideInput: boolean }

export type Notebook = { language: string; cells: NotebookCell[] }

type Json = Record<string, unknown>

function text(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.filter((part) => typeof part === 'string').join('')
  return ''
}

// Terminal colour codes have no meaning on the page.
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g

function plain(value: unknown) {
  return text(value).replace(ANSI, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '')
}

function base64(value: unknown) {
  return text(value).replace(/\s+/g, '')
}

// These outputs need a kernel or a script that the page does not run.
const LIVE = ['application/vnd.jupyter.widget-view+json', 'application/vnd.plotly.v1+json', 'application/javascript']

function fromBundle(data: Json): NotebookOutput | null {
  if (data['image/png']) return { kind: 'image', src: `data:image/png;base64,${base64(data['image/png'])}`, alt: plain(data['text/plain']) }
  if (data['image/jpeg']) return { kind: 'image', src: `data:image/jpeg;base64,${base64(data['image/jpeg'])}`, alt: plain(data['text/plain']) }
  if (data['image/svg+xml']) {
    const svg = Buffer.from(text(data['image/svg+xml']), 'utf8').toString('base64')
    return { kind: 'image', src: `data:image/svg+xml;base64,${svg}`, alt: plain(data['text/plain']) }
  }
  if (LIVE.some((type) => type in data)) return { kind: 'live' }
  if (data['text/html']) return { kind: 'html', html: text(data['text/html']) }
  if (data['text/markdown']) return { kind: 'markdown', text: text(data['text/markdown']) }
  if (data['text/latex']) return { kind: 'latex', tex: text(data['text/latex']) }
  if (data['text/plain']) return { kind: 'text', text: plain(data['text/plain']) }
  return null
}

function parseOutput(output: Json): NotebookOutput | null {
  const type = output.output_type
  if (type === 'stream') {
    const value = plain(output.text)
    return value ? { kind: 'stream', name: text(output.name) || 'stdout', text: value } : null
  }
  if (type === 'error') {
    const trace = Array.isArray(output.traceback) ? output.traceback.map(plain).join('\n') : ''
    return { kind: 'error', text: trace || `${text(output.ename)}: ${text(output.evalue)}` }
  }
  if ((type === 'display_data' || type === 'execute_result') && output.data && typeof output.data === 'object') {
    return fromBundle(output.data as Json)
  }
  return null
}

function tagsOf(cell: Json): string[] {
  const metadata = cell.metadata as Json | undefined
  return Array.isArray(metadata?.tags) ? (metadata.tags as unknown[]).filter((tag): tag is string => typeof tag === 'string') : []
}

function attachmentsOf(cell: Json) {
  const result: Record<string, string> = {}
  const attachments = cell.attachments
  if (!attachments || typeof attachments !== 'object') return result
  for (const [name, bundle] of Object.entries(attachments as Record<string, Json>)) {
    for (const type of ['image/png', 'image/jpeg', 'image/gif', 'image/webp']) {
      if (bundle?.[type]) {
        result[name] = `data:${type};base64,${base64(bundle[type])}`
        break
      }
    }
  }
  return result
}

/**
 * Read a notebook file. The function throws an error with a plain message
 * when the file is not an nbformat 4 notebook.
 *
 * Cell tags from Jupyter Book work here: `remove-cell`, `remove-input`,
 * `remove-output`.
 */
export function parseNotebook(raw: string): Notebook {
  let json: Json
  try {
    json = JSON.parse(raw) as Json
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  if (!Array.isArray(json.cells)) throw new Error('The file has no cells. It must be a Jupyter notebook (nbformat 4).')
  if (typeof json.nbformat === 'number' && json.nbformat < 4) {
    throw new Error('The notebook uses an old format. Save it again with a current Jupyter version.')
  }

  const metadata = (json.metadata ?? {}) as Json
  const language =
    text((metadata.language_info as Json | undefined)?.name) || text((metadata.kernelspec as Json | undefined)?.language) || 'python'

  const cells: NotebookCell[] = []
  for (const cell of json.cells as Json[]) {
    const tags = tagsOf(cell)
    if (tags.includes('remove-cell')) continue
    const source = text(cell.source)

    if (cell.cell_type === 'markdown') {
      if (source.trim()) cells.push({ kind: 'markdown', source, attachments: attachmentsOf(cell) })
      continue
    }
    if (cell.cell_type !== 'code') continue

    const outputs = tags.includes('remove-output')
      ? []
      : (Array.isArray(cell.outputs) ? (cell.outputs as Json[]) : [])
          .map(parseOutput)
          .filter((output): output is NotebookOutput => output !== null)
    const hideInput = tags.includes('remove-input') || !source.trim()
    if (hideInput && !outputs.length) continue

    cells.push({
      kind: 'code',
      source: source.replace(/\n+$/, ''),
      count: typeof cell.execution_count === 'number' ? cell.execution_count : null,
      outputs,
      hideInput,
    })
  }

  return { language, cells }
}
