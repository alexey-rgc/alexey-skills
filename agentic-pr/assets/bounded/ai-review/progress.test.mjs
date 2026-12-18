import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { conclude } from './format.mjs'
import { openProgress } from './progress.mjs'
import { review } from './review.mjs'
import { verify } from './verify.mjs'

const files = Array.from({ length: 15 }, (_, i) => ({ path: `module${i}.py`, patch: '+line' }))
const finding = {
  severity: 'blocker',
  path: files[0].path,
  line: 1,
  rule: 'data loss',
  problem: 'A row disappears',
  scenario: 'On retry',
  fix: 'Keep the key',
}
const answer = (value) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(value) }] })
const stop = () => {
  throw Object.assign(Error('Run budget exhausted'), { stop: true })
}

function fakeModel(calls, { fail, omit, candidate }) {
  function start(name) {
    calls.push(name)
    if (name === fail) stop()
  }
  return {
    async ask({ messages, kind }) {
      const content = messages[0].content
      if (kind === 'verify') {
        start('verify')
        return answer({ verdicts: [{ id: 1, verdict: 'confirmed', severity: 'blocker', evidence: 'matched' }] })
      }
      if (content.startsWith('This is the whole change')) {
        start('whole')
        return answer({ checked: [], findings: [] })
      }
      const group = JSON.parse(content.slice(content.indexOf('\n[') + 1))
      if (messages.length === 1) {
        start(group[0].path)
        return {
          stop_reason: 'tool_use',
          content: [{ type: 'tool_use', id: 'q', name: 'search', input: { pattern: 'caller', paths: '.' } }],
        }
      }
      const checked = group.filter(({ path }) => path !== omit).map(({ id }) => id)
      return answer({ checked, findings: candidate && group[0].path === 'module0.py' ? [finding] : [] })
    },
  }
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'review-progress-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const saved = join(dir, 'progress.json')
  const restored = join(dir, 'restore.json')
  const calls = []
  async function run({
    input = files,
    fail,
    omit,
    tree = 'tree',
    scope = {},
    source = 'no match',
    candidate = false,
  } = {}) {
    calls.length = 0
    const checkpoints = openProgress({
      directory: dir,
      repository: 'owner/repo',
      pr: '17',
      controller: 'reviewer',
      rules: 'rules',
      tree,
      ...scope,
    })
    const context = { rules: 'rules', look: () => source, checkpoints }
    const client = fakeModel(calls, { fail, omit, candidate })
    const found = await review(input, client, context)
    const checked = await verify(found.findings, client, context)
    return conclude({ ...found, findings: checked.findings, files: input.length })
  }
  return { run, calls, saved, restored, resume: () => copyFileSync(saved, restored) }
}

test('after a failed whole pass, reuse checked batches and preserve their blocker', async (t) => {
  const { run, resume, calls } = fixture(t)
  assert.equal((await run({ candidate: true, fail: 'whole' })).complete, false)
  resume()
  const final = await run()
  assert.deepEqual(calls, ['whole'])
  assert.equal(final.complete, true)
  assert.equal(final.verdict, 'fail')
})

test('unverified findings must be checked again, even with every batch restored', async (t) => {
  const { run, resume, calls } = fixture(t)
  assert.equal((await run({ candidate: true, fail: 'verify' })).verdict, 'incomplete')
  resume()
  assert.equal((await run()).verdict, 'fail')
  assert.deepEqual(calls, ['verify'])
})

test('retry only omitted units, do not count an omission as coverage', async (t) => {
  const { run, resume, calls } = fixture(t)
  assert.equal((await run({ omit: 'module2.py' })).verdict, 'incomplete')
  resume()
  assert.equal((await run()).verdict, 'pass')
  assert.deepEqual(calls, ['module2.py'])
})

test('a changed patch invalidates its batch, a new tree invalidates whole and verification', async (t) => {
  const { run, resume, calls } = fixture(t)
  await run({ candidate: true })
  resume()
  const input = files.with(14, { ...files[14], patch: '+different' })
  assert.equal((await run({ input, tree: 'next' })).verdict, 'fail')
  assert.deepEqual(calls.sort(), ['module12.py', 'verify', 'whole'])
})

test('new search matches invalidate batches on a different tree even with identical patches', async (t) => {
  const { run, resume, calls, saved } = fixture(t)
  await run({ source: 'private contents of the caller' })
  assert.doesNotMatch(readFileSync(saved, 'utf8'), /private contents|\+line/)
  resume()
  await run({ tree: 'next', source: 'new caller' })
  assert.deepEqual(calls.sort(), ['module0.py', 'module12.py', 'whole'])
})

test('the reviewer, rules, repository, PR and malformed state cannot silently supply coverage', async (t) => {
  const { run, resume, calls, restored } = fixture(t)
  await run({ candidate: true })
  resume()
  for (const scope of [{ controller: 'changed' }, { rules: 'other' }, { pr: '18' }, { repository: 'other/repo' }]) {
    await run({ scope })
    assert.equal(calls.length, 3)
  }
  for (const bad of ['{', '{}', readFileSync(restored, 'utf8').replace('A row disappears', 'forged')]) {
    writeFileSync(restored, bad)
    assert.equal((await run()).verdict, 'pass')
    assert.equal(calls.length, 3)
  }
})
