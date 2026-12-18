import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import config from './config.mjs'
import { arrange } from './credentials.mjs'

// This function is installed in the child before the controller loads. All replies
// are local streams. A large synthetic bill leaves no room for a follow-up call.
function installFake(exhaust) {
  globalThis.fetch = async (_, { body }) => {
    const whole = JSON.parse(body).messages[0].content.startsWith('This is the whole change')
    const spend = whole && exhaust
    const block = spend
      ? { type: 'tool_use', name: 'search', id: 'q', input: { pattern: 'call', paths: '.' } }
      : { type: 'text', text: JSON.stringify({ checked: whole ? [] : [1], findings: [] }) }
    const usage = { input_tokens: spend ? 4_850_000 : 10, output_tokens: 1 }
    const events = [
      { type: 'message_start', message: { usage } },
      { type: 'content_block_start', index: 0, content_block: block },
      { type: 'message_delta', delta: { stop_reason: spend ? 'tool_use' : 'end_turn' } },
      { type: 'message_stop' },
    ]
    return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n`).join(''))
  }
}

// The API key has no credit left: the provider's own refusal, HTTP 402.
function installBroke() {
  globalThis.fetch = async () => {
    const error = { type: 'billing_error', message: 'Your credit balance is too low to access the API.' }
    return new Response(JSON.stringify({ type: 'error', error }), { status: 402 })
  }
}

// The Anthropic key has no credit. OpenRouter answers in Anthropic's format and OpenAI in its
// own, after one lookup in the repository.
function installOthers() {
  const stream = (events) => new Response(events.map((event) => `data: ${JSON.stringify(event)}\n`).join(''))
  const found = (whole) => JSON.stringify({ checked: whole ? [] : [1], findings: [] })
  globalThis.fetch = async (url, { headers, body }) => {
    const sent = JSON.parse(body)
    const { host } = new URL(url)
    if (host === 'api.anthropic.com') {
      const error = { type: 'billing_error', message: 'Your credit balance is too low to access the API.' }
      return new Response(JSON.stringify({ type: 'error', error }), { status: 402 })
    }
    if (host === 'openrouter.ai') {
      const right = headers.authorization === 'Bearer test-only-router' && sent.provider.only[0] === 'anthropic'
      if (!right) return new Response('{}', { status: 400 })
      const whole = sent.messages[0].content.startsWith('This is the whole change')
      return stream([
        { type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 1 } } },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: found(whole) } },
        { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
        { type: 'message_stop' },
      ])
    }
    if (headers.authorization !== 'Bearer test-only-openai') return new Response('{}', { status: 401 })
    const whole = sent.input[1].content.startsWith('This is the whole change')
    const read = sent.input.find((item) => item.type === 'function_call_output')
    const call = { type: 'function_call', call_id: 'c1', name: 'read_file' }
    const item = read
      ? { type: 'message', content: [{ type: 'output_text', text: found(whole) }] }
      : { ...call, arguments: JSON.stringify({ path: 'a.py', first: 1, last: 1 }) }
    if (read && read.output !== '1\tvalue = 1') return new Response('{}', { status: 400 })
    return stream([
      { type: 'response.created' },
      { type: 'response.output_item.done', output_index: 0, item },
      { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 10, output_tokens: 1 } } },
    ])
  }
}

test('a second controller process finishes the interrupted review on an equivalent merge tree', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'review-controller-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = {
    HOME: cwd,
    PATH: process.env.PATH,
    GITHUB_REPOSITORY: 'example/repo',
    PR: '3',
    ANTHROPIC_API_KEY: 'test-only',
    BUDGET: '20',
    RUNNER_TEMP: cwd,
    GITHUB_STEP_SUMMARY: join(cwd, 'summary'),
  }
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], {
      cwd,
      env,
      encoding: 'utf8',
    }).trim()
  git('init', '-q', '-b', 'main')
  for (const path of config.rules) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true })
    writeFileSync(join(cwd, path), 'Test rules')
    git('add', path)
  }
  env.BASE_SHA = git('commit-tree', git('write-tree'), '-m', 'base')
  writeFileSync(join(cwd, 'a.py'), 'value = 1')
  git('add', 'a.py')
  const tree = git('write-tree')
  env.HEAD_SHA = git('commit-tree', tree, '-p', env.BASE_SHA, '-m', 'topic')
  const preload = join(cwd, 'fake.mjs')
  // The controller's clock is fixed: which credential goes first depends on the day of the week
  // and on the reset time the config names. `far` is a noon away from it, `near` one close to it.
  const noons = Array.from({ length: 7 }, (_, day) => new Date(Date.UTC(2026, 11, 14 + day, 12)))
  const leads = (time) => arrange(time, { ANTHROPIC_API_KEY: 'k', CLAUDE_CODE_OAUTH_TOKEN: 't' })[0].provider
  const far = noons.find((time) => leads(time) === 'anthropic')
  const near = noons.find((time) => leads(time) === 'claude-plan')
  let clock = far
  function run(exhaust, install = installFake) {
    const fixed = `import { mock } from 'node:test'\nmock.timers.enable({ apis: ['Date'], now: ${clock.getTime()} })\n`
    writeFileSync(preload, `${fixed};(${install.toString()})(${Boolean(exhaust)})`)
    const merge = git('commit-tree', tree, '-p', env.BASE_SHA, '-p', env.HEAD_SHA, '-m', exhaust || 'retry')
    execFileSync(process.execPath, ['--import', preload, join(import.meta.dirname, 'run.mjs')], {
      cwd,
      env: { ...env, MERGE_SHA: merge },
    })
    return JSON.parse(readFileSync(join(cwd, 'review.json'), 'utf8'))
  }
  const first = run('exhaust')
  assert.equal(first.verdict, 'incomplete')
  assert.deepEqual(first.errors, ['Run budget exhausted'])
  assert.equal(first.calls, 2)
  assert.equal(first.budgetUSD, 20)
  assert.equal(first.limited, true)
  assert.ok(first.reportedUSD < 20 && first.reportedUSD > 19)
  assert.match(
    readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'),
    /Stopped at the spending limit\.\*\* .*label `review-budget:40`.*`gh workflow run ai-review\.yml -f pr=3 -f budget=40`/,
  )
  copyFileSync(join(cwd, 'progress.json'), join(cwd, 'restore.json'))
  // The base branch moved on meanwhile: saved work no longer depends on its commit.
  env.BASE_SHA = git('commit-tree', git('rev-parse', `${env.BASE_SHA}^{tree}`), '-p', env.BASE_SHA, '-m', 'later')
  delete env.BUDGET
  env.BUDGET_LABEL = '9'
  const retry = run('')
  assert.deepEqual([retry.budgetUSD, retry.budgetSource], [9, 'review-budget label'])
  delete env.BUDGET_LABEL
  assert.equal(retry.model, 'claude-opus-5-5')
  assert.equal(retry.verdict, 'pass')
  assert.equal(retry.calls, 1)
  assert.equal(retry.reused.batch, 1)
  assert.equal(retry.whole, true)
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /Reused 1 batch, 0 partial batches/)
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'progress.json'), 'utf8')).data.entries, [])

  // A part of the phase was merged with a complete review of a.py as it is now: no batch, the
  // smallest limit, and a manual run's own model.
  rmSync(join(cwd, 'restore.json'))
  const part = { parts: [12], files: { 'a.py': [git('rev-parse', `${tree}:a.py`)] } }
  const settle = (merges) => writeFileSync(join(cwd, 'parts.json'), JSON.stringify({ ...part, merges }))
  Object.assign(env, { MODEL: 'claude-sonnet-5-5', BASE_REF: 'phase', DEFAULT_BRANCH: 'main' })
  // The same content counts only if the commit that brought it onto the branch is that part's
  // merge, reviewed and without a blocker on the file. A direct push, an unreviewed part and
  // a blocked file each get the detailed pass.
  for (const merges of [
    {},
    { [env.HEAD_SHA]: { part: 12, blocked: null } },
    { [env.HEAD_SHA]: { part: 12, blocked: ['a.py'] } },
  ]) {
    settle(merges)
    const again = run('')
    assert.deepEqual([again.calls, again.covered], [2, []])
  }
  settle({ [env.HEAD_SHA]: { part: 12, blocked: ['other.py'] } })
  const phase = run('')
  assert.deepEqual([phase.calls, phase.covered, phase.budgetUSD], [1, ['a.py'], 5])
  assert.match(phase.budgetSource, /4 \+ 1 × 1 pieces of the whole-change pass/)
  assert.equal(phase.model, 'claude-sonnet-5-5')
  assert.equal(phase.verdict, 'pass')
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /1 file had the detailed pass in #12/)
  delete env.MODEL
  assert.equal(run('').model, 'claude-opus-5-5')

  // The API key runs out of credit and a plan token is set: the same review finishes on the
  // plan, through the CLI, which gets the token and nothing else of this job.
  rmSync(join(cwd, 'parts.json'))
  const bin = join(cwd, 'bin')
  mkdirSync(bin)
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh\nexec node "${join(import.meta.dirname, 'fixtures/claude.mjs')}" "$@"\n`,
  )
  chmodSync(join(bin, 'claude'), 0o755)
  Object.assign(env, { CLAUDE_CODE_OAUTH_TOKEN: 'test-only-token', PATH: `${bin}:${env.PATH}` })
  const plan = run('', installBroke)
  assert.deepEqual(
    [plan.verdict, plan.whole, plan.missing, plan.calls, plan.switched, plan.exhausted],
    ['pass', true, [], 4, ['Anthropic: no credit is left'], false],
  )
  assert.deepEqual([plan.reportedUSD, plan.planUSD], [0.84, 0.84])
  assert.match(
    readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'),
    /\$0\.84 of it ran on a Claude plan and was not billed\.\n\nRan on Claude plan \(claude-opus-5-5\)\.\n\n\*\*Changed credential during the run:\*\* Anthropic: no credit is left\./,
  )
  const seen = readFileSync(join(cwd, 'claude-seen.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(seen.length, 2)
  for (const { env: given, replies } of seen) {
    assert.equal(given.CLAUDE_CODE_OAUTH_TOKEN, 'test-only-token')
    assert.deepEqual([given.ANTHROPIC_API_KEY, given.GITHUB_REPOSITORY], [undefined, undefined])
    assert.equal(replies[2].result.content[0].text, '1\tvalue = 1')
  }

  // Near the plan's weekly reset, when the config names one, the plan goes first and the API
  // key is never asked.
  if (near) {
    clock = near
    const early = run('', installBroke)
    assert.deepEqual([early.verdict, early.calls, early.switched, early.planUSD], ['pass', 2, [], 0.84])
    clock = far
  }

  // The plan is at its limit too: the review stops, keeps what it has and says what is left.
  writeFileSync(join(cwd, 'FAKE_CLAUDE'), 'limit')
  const none = run('', installBroke)
  const both = 'Anthropic: no credit is left; Claude plan: its usage limit is reached'
  assert.deepEqual([none.verdict, none.exhausted, none.stopped, none.limited], ['incomplete', true, both, false])
  assert.match(
    readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'),
    /\*\*Stopped: Anthropic: no credit is left; Claude plan: its usage limit is reached\.\*\* .*`gh workflow run ai-review\.yml -f pr=3`.*\n\nNo credential is left\..*`@codex review`/,
  )

  // Keys of other providers back the Anthropic key up the same way: an OpenRouter key runs the
  // same Claude model, and an OpenAI key its own model, with the reviewer's own lookups.
  rmSync(join(cwd, 'FAKE_CLAUDE'))
  delete env.CLAUDE_CODE_OAUTH_TOKEN
  env.OPENROUTER_API_KEY = 'test-only-router'
  const routed = run('', installOthers)
  assert.deepEqual(
    [routed.verdict, routed.calls, routed.ran, routed.switched],
    ['pass', 4, ['OpenRouter key (anthropic/claude-opus-5.5)'], ['Anthropic: no credit is left']],
  )
  delete env.OPENROUTER_API_KEY
  env.OPENAI_API_KEY = 'test-only-openai'
  const gpt = run('', installOthers)
  assert.deepEqual(
    [gpt.verdict, gpt.whole, gpt.missing, gpt.calls, gpt.ran, gpt.exhausted],
    ['pass', true, [], 6, [`OpenAI API key (${config.openai.model.main})`], false],
  )
  assert.match(
    readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'),
    /\n\nRan on OpenAI API key \([\w.-]+\)\.\n\n\*\*Changed credential during the run:\*\* Anthropic: no credit is left\./,
  )
  delete env.OPENAI_API_KEY

  // After a push the review covers what changed since the last complete one. Stopped at its
  // limit, it names the re-run that plans the same work, not a manual run of every file.
  env.BUDGET = '20'
  const earlier = git('commit-tree', git('rev-parse', `${env.BASE_SHA}^{tree}`), '-p', env.BASE_SHA, '-m', 'earlier')
  writeFileSync(join(cwd, 'previous.json'), JSON.stringify({ head: earlier, complete: true, blockers: [] }))
  const pushed = run('exhaust')
  assert.deepEqual([pushed.verdict, pushed.limited], ['incomplete', true])
  assert.match(pushed.scope, /^1 of 1 files, changed since /)
  assert.match(pushed.next, /label `review-budget:40` and re-run this job\. A manual run reviews every file again/)
  assert.doesNotMatch(pushed.next, /gh workflow run/)
})
