// Check size warnings against the full review plan without model credentials.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { plan, weight } from './review.mjs'
import { size } from './size.mjs'

test('the full plan counts documents and skips, with only test paths in the whole pass', () => {
  const files = ['a.py', 'a.test.js', 'b.md', 'uv.lock'].map((path) => ({ path, patch: '+é' }))
  const expected = '{"changes":[{"path":"a.py","patch":"+é"},{"path":"b.md","patch":"+é"}],"tests":["a.test.js"]}'
  const { summary, warning } = size(files)
  assert.equal(
    summary,
    `Files 4 · Review batches 1 · Whole bytes ${Buffer.byteLength(expected)} · Documents 1 · Skipped 1 · Unsupported 0`,
  )
  assert.equal(warning, '')
})

test('the eighth batch triggers the split warning even with a small whole pass', () => {
  const files = Array.from({ length: 85 }, (_, i) => ({ path: `${i}.py`, patch: '+x' }))
  assert.equal(size(files.slice(0, 84)).warning, '')
  assert.match(size(files).warning, /split/i)
})

test('one million whole bytes warns and only exceeding the review limit guarantees a gap', () => {
  const overhead = Buffer.byteLength('{"changes":[{"path":"a.md","patch":""}],"tests":[]}')
  const check = (bytes) => size([{ path: 'a.md', patch: 'é'.repeat(100) + 'x'.repeat(bytes - overhead - 200) }])
  assert.equal(check(999_999).warning, '')
  assert.match(check(1_000_000).warning, /split/i)
  assert.doesNotMatch(check(1_500_000).warning, /incomplete/i)
  assert.match(check(1_500_001).warning, /incomplete/i)
})

test('empty changes and unsupported patches leave gaps, intentional skips do not', () => {
  assert.match(size([]).warning, /nothing to review/i)
  const skipped = size([{ path: 'uv.lock', patch: '+x' }])
  assert.equal(skipped.warning, '')
  assert.match(skipped.summary, /Whole bytes 0/)
  const unsupported = size([{ path: 'a.py', patch: 'x'.repeat(80_001) }])
  assert.match(unsupported.summary, /Unsupported 1/)
  assert.match(unsupported.warning, /incomplete/i)
})

test('the CLI checks trusted merge parents without secrets and prints only safe counts and advice', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'review-size-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const summary = join(dir, 'summary')
  writeFileSync(summary, 'Earlier step\n')
  writeFileSync(
    join(dir, 'git'),
    `#!/bin/sh
case "$*" in
  'show -s --format=%P merge') echo 'base head' ;;
  *'--name-only -z base merge') printf 'evil\\n::error::@user<img>\\000uv.lock\\000' ;;
  *'--unified=6 base merge -- '*) echo 'Binary files a and b differ' ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o700 },
  )
  const run = (head) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'size.mjs')], {
      cwd: dir,
      env: { PATH: dir, BASE_SHA: 'base', MERGE_SHA: 'merge', HEAD_SHA: head, GITHUB_STEP_SUMMARY: summary },
      encoding: 'utf8',
    })
  const stale = run('stale')
  assert.equal(stale.status, 1)
  assert.equal(readFileSync(summary, 'utf8'), 'Earlier step\n')
  const { stdout: output, status, stderr } = run('head')
  assert.equal(status, 0, stderr)
  const report = readFileSync(summary, 'utf8')
  assert.ok(report.startsWith('Earlier step\n'))
  assert.match(output, /^::warning::.*fix/im)
  for (const text of [output, report]) {
    assert.match(text, /Files 2 · Review batches 0 · Whole bytes \d+ · Documents 0 · Skipped 1 · Unsupported 1/)
    assert.match(text, /incomplete/i)
    assert.doesNotMatch(text, /evil|::error::|@user|<img>|uv\.lock|Binary files|\$|USD/)
  }
})

test('a change the usual limit cannot cover is told so, without an amount', () => {
  const files = Array.from({ length: 12 * 22 }, (_, i) => ({ path: `${i}.py`, patch: '+x' }))
  assert.match(size(files.slice(0, 12 * 21)).warning, /^Large AI review/)
  const { warning } = size(files)
  assert.match(warning, /review-budget label/)
  assert.doesNotMatch(warning, /\$|USD|\d/)
})

test('a large whole-change pass with few batches is sized by the pass', () => {
  const documents = (bytes) => [{ path: 'a.md', patch: 'x'.repeat(bytes) }]
  assert.deepEqual(weight(plan(documents(100))), { units: 1, unit: 'pieces of the whole-change pass' })
  assert.equal(weight(plan(documents(900_000))).units, 12)
  assert.deepEqual(weight(plan([{ path: 'a.py', patch: '+x' }])), { units: 1 })
})
