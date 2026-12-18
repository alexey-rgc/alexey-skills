// Exercise review artifact selection and extraction without contacting GitHub.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { restore } from './restore.mjs'

const repo = { full_name: 'example/project', id: 1 }
const workflow = { id: 2, path: '.github/workflows/ai-review.yml' }
const run = {
  id: 3,
  workflow_id: workflow.id,
  path: workflow.path,
  repository: repo,
  head_repository: repo,
  head_branch: 'sam/topic',
  event: 'pull_request_target',
  pull_requests: [{ number: 17, base: { ref: 'main' } }],
  conclusion: 'failure',
}
const artifact = {
  id: 4,
  name: 'review-progress-17',
  size_in_bytes: 200,
  expired: false,
  created_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  workflow_run: { id: 3, repository_id: 1, head_repository_id: 1, head_branch: 'sam/topic' },
}
const progress = '{"completed":[1]}'
const root = 'repos/example/project/actions'
const listing = `${root}/artifacts?name=review-progress-17&per_page=100`

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'restore-test-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const temp = join(home, 'runner')
  mkdirSync(temp)
  const env = { GITHUB_REPOSITORY: repo.full_name, PR: '17', RUNNER_TEMP: temp, GH_TOKEN: 'secret', GITHUB_RUN_ID: '3' }
  const output = join(temp, 'restore.json')
  t.mock.method(console, 'log', () => {})
  const warnings = t.mock.method(console, 'warn', () => {})
  const downloads = []
  const requests = []
  const responses = {
    [`${root}/workflows/ai-review.yml`]: workflow,
    [`${root}/runs/3`]: run,
    [listing]: { artifacts: [artifact] },
  }
  function zip(files) {
    for (const [name, text] of Object.entries(files)) writeFileSync(join(home, name), text)
    return execFileSync('zip', ['-q', '-', ...Object.keys(files)], { cwd: home })
  }
  function attempt(bytes) {
    writeFileSync(output, 'stale')
    restore(env, (path, ...args) => {
      requests.push([path, ...args])
      if (path.endsWith('/zip')) {
        downloads.push(path)
        return bytes
      }
      return JSON.stringify(responses[path])
    })
  }
  return { env, home, temp, output, responses, requests, downloads, warnings, zip, attempt }
}

test('a rerun restores the newest trusted failed review, skipping unrelated runs before download', (t) => {
  const { responses, zip, attempt, downloads, temp, output, warnings } = fixture(t)
  responses[listing] = {
    artifacts: [
      { ...artifact, id: 9, expired: true },
      { ...artifact, id: 8, name: 'review-progress-170' },
      { ...artifact, id: 7, workflow_run: { ...artifact.workflow_run, id: 6 } },
      { ...artifact, id: 5, created_at: new Date(Date.now() - 10000).toISOString() },
      artifact,
    ],
  }
  responses[`${root}/runs/6`] = { ...run, id: 6, workflow_id: 100 }
  attempt(zip({ 'progress.json': progress }))
  assert.deepEqual(downloads, [`${root}/artifacts/4/zip`])
  assert.deepEqual(readdirSync(temp), ['restore.json'])
  assert.equal(readFileSync(output, 'utf8'), progress)
  assert.equal(warnings.mock.callCount(), 0)
})

test('one page and ten run lookups bound the search even when every recent candidate is unrelated', (t) => {
  const { responses, requests, attempt, downloads } = fixture(t)
  const recent = Array.from({ length: 10 }, (_, i) => {
    const id = 10 + i
    responses[`${root}/runs/${id}`] = { ...run, id, workflow_id: 100 }
    return { ...artifact, id, workflow_run: { ...artifact.workflow_run, id } }
  })
  responses[listing] = { artifacts: [artifact, ...recent] }
  attempt()
  assert.deepEqual(requests[0], [listing])
  assert.deepEqual(
    requests.slice(2),
    recent.reverse().map(({ id }) => [`${root}/runs/${id}`]),
  )
  assert.deepEqual(downloads, [])
})

test('a manual re-request can resume a previous run without PR associations', (t) => {
  const { env, responses, zip, attempt, output } = fixture(t)
  env.GITHUB_RUN_ID = '20'
  responses[`${root}/runs/3`] = { ...run, event: 'workflow_dispatch', head_branch: 'main', pull_requests: [] }
  responses[listing] = { artifacts: [{ ...artifact, workflow_run: { ...artifact.workflow_run, head_branch: 'main' } }] }
  attempt(zip({ 'progress.json': progress }))
  assert.equal(readFileSync(output, 'utf8'), progress)
})

test('an unlinked target run must match the same-repo PR head, whatever branch it is merged into', (t) => {
  const { responses, zip, attempt, downloads, output } = fixture(t)
  responses[`${root}/runs/3`] = { ...run, pull_requests: [] }
  const pull = { number: 17, head: { ref: 'sam/topic', repo }, base: { ref: 'main', repo } }
  const path = 'repos/example/project/pulls/17'
  for (const change of [
    { number: 18 },
    { base: { ...pull.base, repo: { full_name: 'fork/project' } } },
    { head: { ...pull.head, ref: 'different' } },
    { head: { ...pull.head, repo: { full_name: 'fork/project' } } },
  ]) {
    responses[path] = { ...pull, ...change }
    attempt()
    assert.deepEqual(downloads, [], JSON.stringify(change))
  }
  for (const base of ['main', 'phase-5']) {
    responses[path] = { ...pull, base: { ...pull.base, ref: base } }
    attempt(zip({ 'progress.json': progress }))
    assert.equal(readFileSync(output, 'utf8'), progress)
  }
})

test('refuse mismatched provenance before downloading any bytes', (t) => {
  const { responses, attempt, temp, downloads } = fixture(t)
  const fork = { ...repo, full_name: 'someone/project' }
  for (const change of [
    { id: 99 },
    { event: 'pull_request' },
    { event: 'workflow_dispatch', pull_requests: [] },
    { head_branch: 'release' },
    { repository: fork },
    { head_repository: fork },
    { head_repository: { ...repo, id: 999 } },
    { workflow_id: 999 },
    { path: '.github/workflows/other.yml' },
    { pull_requests: [{ number: 18, base: { ref: 'main' } }] },
  ]) {
    responses[`${root}/runs/3`] = { ...run, ...change }
    attempt()
    assert.deepEqual(downloads, [], JSON.stringify(change))
    assert.deepEqual(readdirSync(temp), [])
  }
  responses[`${root}/runs/3`] = run
  responses[`${root}/workflows/ai-review.yml`] = { ...workflow, path: 'other.yml' }
  attempt()
  assert.deepEqual(downloads, [])
})

test('a normal miss is quiet and removes stale progress', (t) => {
  const { responses, attempt, temp, warnings } = fixture(t)
  responses[listing] = { artifacts: [] }
  attempt()
  assert.deepEqual(readdirSync(temp), [])
  assert.equal(warnings.mock.callCount(), 0)
})

test('oversized, expired or fork artifacts leave no stale data', (t) => {
  const { responses, attempt, downloads, temp, warnings } = fixture(t)
  for (const artifacts of [
    [{ ...artifact, size_in_bytes: 100_000_000 }],
    [{ ...artifact, expires_at: '2000-01-01' }],
    [{ ...artifact, created_at: '2000-01-01' }],
    [{ ...artifact, workflow_run: { ...artifact.workflow_run, head_repository_id: 999 } }],
  ]) {
    responses[listing] = { artifacts }
    attempt()
    assert.deepEqual(downloads, [])
    assert.deepEqual(readdirSync(temp), [])
  }
  assert.equal(warnings.mock.callCount(), 1)
})

test('corrupt, ambiguous or oversized ZIP contents produce only a safe warning', (t) => {
  const { zip, attempt, warnings, temp, downloads } = fixture(t)
  for (const bytes of [
    Buffer.from('bad zip secret'),
    zip({ 'progress.json': 'bad json secret' }),
    zip({ 'unexpected.json': progress }),
    zip({ 'progress.json': progress, 'extra.js': 'secret' }),
    zip({ 'progress.json': JSON.stringify({ large: 'x'.repeat(8 * 1024 * 1024) }) }),
  ]) {
    attempt(bytes)
    assert.deepEqual(readdirSync(temp), [])
  }
  assert.equal(downloads.length, 5)
  assert.equal(warnings.mock.callCount(), 5)
  assert.doesNotMatch(JSON.stringify(warnings.mock.calls.map((call) => call.arguments)), /secret/)
})

test('an authorization failure starts fresh without exposing gh diagnostics', (t) => {
  const { env, temp, output, warnings } = fixture(t)
  writeFileSync(output, 'stale')
  restore(env, () => {
    throw Error('403 secret')
  })
  assert.deepEqual(readdirSync(temp), [])
  assert.equal(warnings.mock.callCount(), 1)
  assert.match(warnings.mock.calls[0].arguments[0], /^::warning::/)
  assert.doesNotMatch(warnings.mock.calls[0].arguments[0], /secret/)
})

test('gh retries only a refused binary ZIP, keeping both attempts out of the logs', (t) => {
  const { home, env, output, temp, zip, responses } = fixture(t)
  writeFileSync(join(home, 'archive.zip'), zip({ 'progress.json': progress }))
  const script = `#!/bin/sh
set -eu
test "$1" = api
case "$2" in
  '${listing}') echo '${JSON.stringify(responses[listing])}' ;;
  '${root}/workflows/ai-review.yml') echo '${JSON.stringify(workflow)}' ;;
  '${root}/runs/3') echo '${JSON.stringify(run)}' ;;
  '${root}/artifacts/4/zip')
    echo "$*" >> downloads
    case "$VERSION:$*" in
      old:*--allow-escape-sequences) echo "unknown flag" >&2; exit 1 ;;
      old:*|new:*--allow-escape-sequences) /bin/cat archive.zip ;;
      new:*)
        echo "secret partial response"
        echo "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway" >&2
        exit 1 ;;
      denied:*) echo "403 secret" >&2; exit 1 ;;
    esac ;;
  *) exit 1 ;;
esac`
  writeFileSync(join(home, 'gh'), script, { mode: 0o700 })
  const command = `api ${root}/artifacts/4/zip\n`
  const path = fileURLToPath(new URL('./restore.mjs', import.meta.url))
  for (const version of ['old', 'new', 'denied']) {
    writeFileSync(join(home, 'downloads'), '')
    const result = spawnSync(process.execPath, [path], {
      cwd: home,
      env: { ...env, PATH: home, VERSION: version },
      encoding: 'utf8',
    })
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /secret/)
    const retry = version === 'new' ? `${command.trim()} --allow-escape-sequences\n` : ''
    assert.equal(readFileSync(join(home, 'downloads'), 'utf8'), command + retry)
    if (version === 'denied') {
      assert.match(result.stderr, /^::warning::/)
      assert.deepEqual(readdirSync(temp), [])
    } else {
      assert.equal(result.stderr, '')
      assert.equal(readFileSync(output, 'utf8'), progress)
    }
  }
})
