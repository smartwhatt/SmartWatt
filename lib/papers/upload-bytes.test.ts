import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { isBundleAuthor } from '../access'
import { fetchHead, uploadBytes } from './upload-bytes'

test('bundle access requires a configured account ID', (t) => {
  const original = process.env.BUNDLE_EDITOR_IDS
  t.after(() => {
    if (original === undefined) delete process.env.BUNDLE_EDITOR_IDS
    else process.env.BUNDLE_EDITOR_IDS = original
  })
  delete process.env.BUNDLE_EDITOR_IDS
  assert.equal(isBundleAuthor({ id: 1 }), false)
  process.env.BUNDLE_EDITOR_IDS = '17, 42'
  assert.equal(isBundleAuthor({ id: 17 }), true)
  assert.equal(isBundleAuthor({ id: 5 }), false)
  assert.equal(isBundleAuthor(null), false)
})

test('upload reads enforce the same limit on buffers and temp files', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'paper-upload-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const tempFilePath = path.join(directory, 'upload')
  const data = Buffer.from('four')
  await writeFile(tempFilePath, data)

  for (const file of [{ data }, { tempFilePath }]) {
    assert.deepEqual(await uploadBytes(file, 4), data)
    await assert.rejects(uploadBytes(file, 3), { status: 413 })
  }
})

test('upload verification does not fetch from outside the configured Blob store', async () => {
  await assert.rejects(fetchHead('http://localhost/file.pdf', 4096), /configured Blob store/)
})
