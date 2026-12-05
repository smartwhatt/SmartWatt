#!/usr/bin/env node
/**
 * Full-page screenshots and a pixel comparison, with Chrome and no dependency.
 *
 *   node paper-kit/tools/shot.mjs capture <url> <out-prefix> [--widths 1280,375] [--scope article]
 *   node paper-kit/tools/shot.mjs diff <a.png> <b.png> [--out diff.png]
 *
 * `capture` writes <out-prefix>-<width>.png and <out-prefix>-<width>.json for
 * each width. The JSON file is a layout record: the box and the text of each
 * element in the scope. Reduced motion is on, so each animation is at its end.
 *
 * `diff` exits with code 1 when the images are different.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

function option(args, name, fallback) {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}

/** Start Chrome and open one page. All commands go through one socket. */
async function openPage() {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'paper-kit-chrome-'))
  const chrome = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--mute-audio', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )

  // Without this exit guard, Chrome that stops at once leaves the await pending
  // with no open handle, and Node ends with no message at all.
  const address = await new Promise((resolve, reject) => {
    let text = ''
    const timer = setTimeout(() => reject(new Error('Chrome did not start in 20 seconds.')), 20_000)
    chrome.stderr.on('data', (chunk) => {
      text += chunk
      const match = text.match(/DevTools listening on (ws:\/\/\S+)/)
      if (match) {
        clearTimeout(timer)
        resolve(match[1])
      }
    })
    chrome.on('error', reject)
    chrome.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`Chrome exited with code ${code} before it was ready. ${text.trim().split('\n').slice(-3).join(' ')}`))
    })
  })

  const socket = new WebSocket(address)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = () => reject(new Error('No connection to Chrome.'))
  })

  let next = 1
  const waiting = new Map()
  const listeners = new Set()
  let closed = null
  const failAll = (error) => {
    if (closed) return
    closed = error
    for (const { reject } of waiting.values()) reject(error)
    waiting.clear()
  }
  socket.onclose = () => failAll(new Error('The connection to Chrome closed.'))
  chrome.on('exit', (code) => failAll(new Error(`Chrome exited with code ${code}.`)))
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id && waiting.has(message.id)) {
      const { resolve, reject } = waiting.get(message.id)
      waiting.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    } else {
      for (const listener of listeners) listener(message)
    }
  }

  const raw = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      if (closed) {
        reject(closed)
        return
      }
      const id = next++
      waiting.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })

  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true })

  return {
    send: (method, params) => raw(method, params, sessionId),
    on: (name, callback) => {
      const listener = (message) => {
        if (message.method === name) callback(message.params)
      }
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    once: (name, ms = 60_000) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          listeners.delete(listener)
          reject(new Error(`No "${name}" event in ${ms / 1000} seconds.`))
        }, ms)
        const listener = (message) => {
          if (message.method !== name || message.sessionId !== sessionId) return
          clearTimeout(timer)
          listeners.delete(listener)
          resolve(message.params)
        }
        listeners.add(listener)
      }),
    async evaluate(expression) {
      const result = await raw('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
      }
      return result.result.value
    },
    async close() {
      socket.close()
      chrome.kill()
      await new Promise((resolve) => chrome.on('exit', resolve))
      await rm(profile, { recursive: true, force: true }).catch(() => {})
    },
  }
}

/** Runs in the page: load all lazy content, then give the height and the layout record. */
const SETTLE = (scope) => `(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
    window.scrollTo(0, y)
    await wait(90)
  }
  window.scrollTo(0, document.documentElement.scrollHeight)
  await wait(300)
  await document.fonts.ready
  await Promise.all([...document.images].map((image) => image.complete || new Promise((done) => {
    image.addEventListener('load', done, { once: true })
    image.addEventListener('error', done, { once: true })
  })))
  document.querySelectorAll('nextjs-portal').forEach((node) => node.remove())
  window.scrollTo(0, 0)
  await wait(1200)

  const root = document.querySelector(${JSON.stringify(scope)}) || document.body
  const boxes = []
  for (const node of root.querySelectorAll('*')) {
    if (!node.getClientRects().length) continue
    const box = node.getBoundingClientRect()
    const own = [...node.childNodes].filter((child) => child.nodeType === 3).map((child) => child.data.trim()).join(' ').trim()
    boxes.push([node.tagName.toLowerCase(), Math.round(box.x * 2) / 2, Math.round((box.y + window.scrollY) * 2) / 2, Math.round(box.width * 2) / 2, Math.round(box.height * 2) / 2, own])
  }
  return { height: Math.ceil(document.documentElement.scrollHeight), boxes }
})()`

async function capture(args) {
  const [url, prefix] = args
  if (!url || !prefix) throw new Error('Use: capture <url> <out-prefix> [--widths 1280,375] [--scope article]')
  const widths = option(args, '--widths', '1280,375').split(',').map(Number)
  const scope = option(args, '--scope', 'article')

  const page = await openPage()
  try {
    await page.send('Page.enable')
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })

    for (const width of widths) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
      const loaded = page.once('Page.loadEventFired')
      await page.send('Page.navigate', { url })
      await loaded

      const { height, boxes } = await page.evaluate(SETTLE(scope))
      const { data } = await page.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height, scale: 1 },
      })
      await writeFile(`${prefix}-${width}.png`, Buffer.from(data, 'base64'))
      await writeFile(`${prefix}-${width}.json`, JSON.stringify(boxes))
      console.log(`${prefix}-${width}.png  ${width} x ${height}  ${boxes.length} boxes`)
    }
  } finally {
    await page.close()
  }
}

/** Runs in the page: count the pixels that are different, and draw them. */
const DIFF = (a, b) => `(async () => {
  const load = async (base64) => createImageBitmap(await (await fetch('data:image/png;base64,' + base64)).blob())
  const [a, b] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})])
  const width = Math.max(a.width, b.width)
  const height = Math.max(a.height, b.height)
  const pixels = (image) => {
    const context = new OffscreenCanvas(width, height).getContext('2d')
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, width, height).data
  }
  const [left, right] = [pixels(a), pixels(b)]
  const out = new OffscreenCanvas(width, height)
  const context = out.getContext('2d')
  context.globalAlpha = 0.25
  context.drawImage(a, 0, 0)
  context.globalAlpha = 1
  const mark = context.getImageData(0, 0, width, height)
  let count = 0
  let top = height, bottom = -1, minX = width, maxX = -1
  const rows = new Array(height).fill(0)
  for (let i = 0; i < left.length; i += 4) {
    if (left[i] === right[i] && left[i + 1] === right[i + 1] && left[i + 2] === right[i + 2] && left[i + 3] === right[i + 3]) continue
    count++
    const x = (i / 4) % width
    const y = Math.floor(i / 4 / width)
    rows[y]++
    if (y < top) top = y
    if (y > bottom) bottom = y
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    mark.data[i] = 214; mark.data[i + 1] = 40; mark.data[i + 2] = 40; mark.data[i + 3] = 255
  }
  context.putImageData(mark, 0, 0)
  const blob = await out.convertToBlob({ type: 'image/png' })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return {
    sizes: [[a.width, a.height], [b.width, b.height]],
    count,
    area: count ? { x: [minX, maxX], y: [top, bottom] } : null,
    bands: count
      ? rows
          .map((n, y) => [y, n])
          .filter(([, n]) => n > 0)
          .reduce((bands, [y, n]) => {
            const last = bands[bands.length - 1]
            if (last && y === last[1] + 1) {
              last[1] = y
              last[2] += n
            } else bands.push([y, y, n])
            return bands
          }, [])
          .sort((a, b) => b[2] - a[2])
          .slice(0, 6)
      : [],
    image: btoa(binary),
  }
})()`

/** Open a page, wait, and print its console messages and exceptions. */
async function consoleMessages(args) {
  const [url] = args
  if (!url) throw new Error('Use: console <url> [--wait 2500]')
  const wait = Number(option(args, '--wait', '2500'))
  const page = await openPage()
  try {
    await page.send('Runtime.enable')
    await page.send('Log.enable')
    await page.send('Page.enable')
    const messages = []
    page.on('Runtime.consoleAPICalled', (p) => messages.push([`console.${p.type}`, p.args.map((a) => a.value ?? a.description ?? '').join(' ')]))
    page.on('Runtime.exceptionThrown', (p) => messages.push(['exception', p.exceptionDetails.exception?.description || p.exceptionDetails.text]))
    page.on('Log.entryAdded', (p) => messages.push([`log.${p.entry.level}`, p.entry.text]))

    const loaded = page.once('Page.loadEventFired')
    await page.send('Page.navigate', { url })
    await loaded
    await new Promise((resolve) => setTimeout(resolve, wait))

    if (!messages.length) console.log('No console message and no exception.')
    for (const [kind, text] of messages) console.log(`${kind}: ${String(text).slice(0, 600)}`)
  } finally {
    await page.close()
  }
}

/** Run one expression in the page and print the value. Useful to inspect a live page. */
async function evaluate(args) {
  const [url, expression] = args
  if (!url || !expression) throw new Error('Use: eval <url> <expression>')
  const page = await openPage()
  try {
    await page.send('Page.enable')
    const loaded = page.once('Page.loadEventFired')
    await page.send('Page.navigate', { url })
    await loaded
    console.log(JSON.stringify(await page.evaluate(expression), null, 2))
  } finally {
    await page.close()
  }
}

async function diff(args) {
  const [first, second] = args
  if (!first || !second) throw new Error('Use: diff <a.png> <b.png> [--out diff.png]')
  const out = option(args, '--out', null)
  const [a, b] = await Promise.all([readFile(first), readFile(second)])

  const page = await openPage()
  try {
    const result = await page.evaluate(DIFF(a.toString('base64'), b.toString('base64')))
    const sameSize = result.sizes[0].join('x') === result.sizes[1].join('x')
    console.log(`sizes: ${result.sizes[0].join(' x ')} and ${result.sizes[1].join(' x ')}`)
    console.log(`different pixels: ${result.count}`)
    if (result.area) console.log(`area: x ${result.area.x.join('-')}, y ${result.area.y.join('-')}`)
    for (const [from, to, n] of result.bands) console.log(`  rows ${from}-${to}: ${n} pixels`)
    if (out && result.count) {
      await writeFile(out, Buffer.from(result.image, 'base64'))
      console.log(`wrote ${out}`)
    }
    if (result.count || !sameSize) process.exitCode = 1
  } finally {
    await page.close()
  }
}

const [command, ...rest] = process.argv.slice(2)
const commands = { capture, diff, eval: evaluate, console: consoleMessages }
if (!commands[command]) {
  console.error('Use: shot.mjs capture <url> <out-prefix> | shot.mjs diff <a.png> <b.png> | shot.mjs eval <url> <expression> | shot.mjs console <url>')
  process.exit(2)
}
commands[command](rest).catch((error) => {
  console.error(error.message)
  process.exit(2)
})
