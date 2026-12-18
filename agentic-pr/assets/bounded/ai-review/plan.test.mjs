import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { reviewer } from './claude.mjs'
import config from './config.mjs'
import { dialogue } from './explore.mjs'
import { summary } from './format.mjs'
import { outcome, planSession } from './plan.mjs'

const env = process.env
// No test may reach the provider.
const offline = async () => assert.fail('A test reached the network')
globalThis.fetch = offline
const reply = (value) => ({
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: JSON.stringify(value) }],
  usage: { input_tokens: 1000, output_tokens: 100 },
})
const refused = (message, reason) => Object.assign(Error(message), { stop: true, reason })
const usage = { input_tokens: 100_000, output_tokens: 1000 }
const conversation = (look = () => 'text') => ({
  look,
  content: 'question',
  kind: 'review',
  system: 'rules',
  schema: {},
})

test('a CLI result is an answer, a spent or refused plan, or one failed conversation', () => {
  const result = (fields) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, ...fields })
  const modelUsage = { 'claude-opus-5-5': { inputTokens: 7, outputTokens: 3, cacheReadInputTokens: 2 } }
  const counted = { input_tokens: 7, output_tokens: 3, cache_creation_input_tokens: 0, cache_read_input_tokens: 2 }
  assert.deepEqual(outcome(result({ structured_output: { checked: [] }, modelUsage })), {
    value: { checked: [] },
    usage: counted,
  })
  // The CLI can also print every message: the result is the last one of that type.
  const stream = JSON.stringify([{ type: 'system' }, JSON.parse(result({ structured_output: { a: 1 } }))])
  assert.deepEqual(outcome(stream), { value: { a: 1 }, usage: null })
  const failure = (stdout, stderr) => {
    try {
      outcome(stdout, stderr)
    } catch (error) {
      return [error.message, error.reason, error.stop, error.usage]
    }
    return assert.fail('Expected a failure')
  }
  const said = (text, fields) => result({ is_error: true, result: text, ...fields })
  const limit = ['Claude plan: its usage limit is reached', 'limit', true]
  assert.deepEqual(failure(said('Claude usage limit reached. Resets at 9am.', { modelUsage })), [...limit, counted])
  assert.deepEqual(failure(said("You've hit your weekly limit")), [...limit, null])
  assert.deepEqual(failure(said('Credit balance is too low')), ['Claude plan: no credit is left', 'credit', true, null])
  const auth = ['Claude plan: the token was refused', 'auth', true, null]
  assert.deepEqual(failure(said('Invalid API key · Please run /login')), auth)
  assert.deepEqual(failure('', 'OAuth token has expired'), auth)
  // The plan still works after a conversation that ran too long or answered off the schema.
  // One that ran out of turns says so, for the client to ask it again elsewhere.
  assert.deepEqual(failure(result({ subtype: 'error_max_turns', is_error: true })), [
    'Claude plan: max turns',
    'turns',
    undefined,
    null,
  ])
  assert.deepEqual(failure(result({ subtype: 'error_max_budget_usd', is_error: true })), [
    'Claude plan: max budget usd',
    undefined,
    undefined,
    null,
  ])
  assert.deepEqual(failure(result({ result: 'prose' })), [
    'Claude plan: the reply did not match the schema',
    undefined,
    undefined,
    null,
  ])
  // Anything else is shown as it was said, cut to one short line.
  assert.deepEqual(failure('', `the claude command is not installed\nmore ${'x'.repeat(500)}`), [
    'Claude plan: the claude command is not installed',
    'provider',
    true,
    null,
  ])
  assert.deepEqual(failure('', ''), ['Claude plan: the CLI gave no result', 'provider', true, null])
  assert.equal(failure('<html>', 'x'.repeat(500))[0].length, 'Claude plan: '.length + 160)
})

test('a credential that fails hands the conversation to the next one, and the run reports it', async (t) => {
  const lines = []
  const looked = []
  const asked = []
  const session = async (ask) => {
    asked.push(ask)
    return { value: { checked: [1] }, usage, lookups: [{ name: 'search', input: { pattern: 'x', paths: '.' } }] }
  }
  // The API refuses for credit, as the provider does: HTTP 402 with its error body.
  let sent = 0
  globalThis.fetch = async () => {
    sent++
    const error = { type: 'billing_error', message: 'Your credit balance is too low to access the API.' }
    return new Response(JSON.stringify({ type: 'error', error }), { status: 402 })
  }
  t.after(() => {
    globalThis.fetch = offline
  })
  const client = reviewer({ budgetUSD: 20, credentials: ['api', 'plan'], session, log: (line) => lines.push(line) })
  const first = await client.converse(
    conversation((call) => looked.push(call)),
    dialogue,
  )
  assert.deepEqual(first, { checked: [1] })
  // What the model read on the plan is replayed, so a batch records it as on the API path.
  assert.deepEqual(looked, [{ name: 'search', input: { pattern: 'x', paths: '.' } }])
  assert.deepEqual(lines, ['Anthropic: no credit is left. Continuing on the Claude plan'])
  const { kind, system, content, schema, model, maxUSD } = asked[0]
  assert.deepEqual([kind, system, content, schema, model], ['review', 'rules', 'question', {}, 'claude-opus-5-5'])
  assert.ok(maxUSD > config.plan.conversationUSD && maxUSD < config.plan.conversationUSD + 0.01)
  // The credential is left for the rest of the run: the next conversation does not try it.
  await client.converse(conversation(), dialogue)
  assert.equal(sent, 1)
  const metrics = client.metrics()
  // 100,000 input and 1,000 output tokens at Opus prices, twice: counted, though not billed.
  // The refused API call was not billed and holds nothing back.
  assert.deepEqual(
    [metrics.reportedUSD, metrics.planUSD, metrics.reservedUSD, metrics.switched, metrics.exhausted],
    [0.84, 0.84, 0.84, ['Anthropic: no credit is left'], false],
  )
  const report = { ...metrics, findings: [], missing: [], errors: [], covered: [], parts: [], complete: true }
  const text = summary(
    { ...report, reused: { batch: 0, partial: 0, whole: 0, verify: 0 }, model: 'm', budgetUSD: 20 },
    [],
  )
  assert.match(text, /Reported cost \$0\.84 of .* \$0\.84 of it ran on a Claude plan and was not billed\./)
  assert.match(text, /\*\*Changed credential during the run:\*\* Anthropic: no credit is left\./)
  assert.doesNotMatch(text, /codex/)
})

test('a spent plan hands over to the API key, and with none left the run stops and says so', async () => {
  const lines = []
  let state = 'works'
  const send = async () => {
    if (state === 'works') return reply({ checked: [2] })
    throw refused('Anthropic: the API key was refused', 'auth')
  }
  const session = async () => {
    throw Object.assign(refused('Claude plan: its usage limit is reached', 'limit'), { usage: null })
  }
  const start = () =>
    reviewer({ budgetUSD: 20, send, credentials: ['plan', 'api'], session, log: (line) => lines.push(line) })
  const client = start()
  assert.deepEqual(await client.converse(conversation(), dialogue), { checked: [2] })
  assert.deepEqual(lines, ['Claude plan: its usage limit is reached. Continuing on the API key'])
  // A plan at its limit used nothing: its reservation is returned.
  assert.deepEqual([client.metrics().planUSD, client.metrics().reservedUSD], [0, client.metrics().reportedUSD])

  state = 'refused'
  const last = start()
  const both = 'Claude plan: its usage limit is reached; Anthropic: the API key was refused'
  await assert.rejects(last.converse(conversation(), dialogue), { message: both, reason: 'credentials', stop: true })
  await assert.rejects(last.converse(conversation(), dialogue), { message: both, reason: 'credentials' })
  assert.equal(lines.at(-1), 'Anthropic: the API key was refused. No credential is left')
  const metrics = last.metrics()
  assert.deepEqual([metrics.exhausted, metrics.switched.length], [true, 2])
  const report = { ...metrics, findings: [], missing: [], errors: [], covered: [], parts: [], complete: false }
  const text = summary(
    {
      ...report,
      reused: { batch: 0, partial: 0, whole: 0, verify: 0 },
      model: 'm',
      budgetUSD: 20,
      stopped: both,
      next: 'Run it again.',
    },
    [],
  )
  assert.match(
    text,
    /\*\*Stopped: Claude plan: its usage limit is reached; Anthropic: the API key was refused\.\*\* Run it again\./,
  )
  assert.match(text, /No credential is left\. .*the comment `@codex review` asks it for a review/)
  assert.doesNotMatch(text, /Changed credential/)
})

test("the run's own spending limit and a failed conversation never change the credential", async () => {
  let ran = 0
  const session = async () => {
    ran++
    return { value: {}, usage, lookups: [] }
  }
  // One call bills nearly the whole limit: the next finds no room.
  const spend = { ...reply({}), usage: { input_tokens: 4_900_000, output_tokens: 0 } }
  const client = reviewer({ budgetUSD: 20, send: async () => spend, credentials: ['api', 'plan'], session })
  const verify = { ...conversation(), kind: 'verify' }
  await client.converse(verify, dialogue)
  await assert.rejects(client.converse(verify, dialogue), { reason: 'budget', stop: true })
  assert.deepEqual([ran, client.metrics().switched, client.metrics().limited], [0, [], true])

  // On the plan the same holds: a conversation that cannot be reserved stops the run.
  const small = reviewer({
    budgetUSD: 1,
    credentials: ['plan', 'api'],
    session,
    send: async () => assert.fail('switched'),
  })
  await assert.rejects(small.converse(verify, dialogue), { reason: 'budget', stop: true })
  assert.equal(ran, 0)

  // A conversation that hangs or answers badly fails alone. One that did not say what it
  // used keeps its reservation; one that did is settled to it.
  const failing = [
    Error('Claude plan: no answer in time'),
    Object.assign(Error('Claude plan: the reply did not match the schema'), { usage }),
  ]
  const flaky = reviewer({
    budgetUSD: 20,
    credentials: ['plan', 'api'],
    send: async () => assert.fail('switched'),
    session: async () => {
      throw failing.shift()
    },
  })
  await assert.rejects(flaky.converse(conversation(), dialogue), { message: 'Claude plan: no answer in time' })
  const held = flaky.metrics().reservedUSD
  assert.ok(held > config.plan.conversationUSD)
  await assert.rejects(flaky.converse(conversation(), dialogue), {
    message: 'Claude plan: the reply did not match the schema',
  })
  const after = flaky.metrics()
  assert.deepEqual([after.switched, after.exhausted, after.planUSD], [[], false, 0.42])
  assert.ok(Math.abs(after.reservedUSD - held - 0.42) < 1e-9)
})

test('a plan conversation that runs out of turns is asked again on the API key, and the plan stays', async () => {
  const tooLong = () => Object.assign(Error('Claude plan: max turns'), { reason: 'turns', usage })
  const lines = []
  let asked = 0
  let sent = 0
  const send = async () => {
    sent++
    return reply({ checked: [2] })
  }
  // The first conversation outgrows the plan; the second fits.
  const session = async () => {
    if (asked++ === 0) throw tooLong()
    return { value: { checked: [3] }, usage, lookups: [] }
  }
  const client = reviewer({
    budgetUSD: 20,
    send,
    credentials: ['plan', 'api'],
    session,
    log: (line) => lines.push(line),
  })
  assert.deepEqual(await client.converse(conversation(), dialogue), { checked: [2] })
  assert.deepEqual(lines, ['Claude plan: max turns. Asking this one again on the API key'])
  // What the plan used before it stopped still counts, and the plan was not left.
  const first = client.metrics()
  assert.deepEqual([first.switched, first.exhausted, first.planUSD, sent], [[], false, 0.42, 1])
  assert.ok(first.reportedUSD > first.planUSD)
  assert.deepEqual(await client.converse(conversation(), dialogue), { checked: [3] })
  assert.deepEqual([asked, sent, client.metrics().switched], [2, 1, []])

  // With no other credential the conversation fails alone, as before.
  const alone = reviewer({ budgetUSD: 20, credentials: ['plan'], session: async () => Promise.reject(tooLong()) })
  await assert.rejects(alone.converse(conversation(), dialogue), { message: 'Claude plan: max turns' })
  assert.deepEqual([alone.metrics().switched, alone.metrics().exhausted], [[], false])

  // The API key refused during the second try is left for the run, and the plan is not: the
  // conversation fails for its length, not for a missing credential.
  const refusing = reviewer({
    budgetUSD: 20,
    credentials: ['plan', 'api'],
    session: async () => Promise.reject(tooLong()),
    send: async () => Promise.reject(refused('Anthropic: the API key was refused', 'auth')),
  })
  await assert.rejects(refusing.converse(conversation(), dialogue), { message: 'Claude plan: max turns' })
  assert.deepEqual(
    [refusing.metrics().switched, refusing.metrics().exhausted],
    [['Anthropic: the API key was refused'], false],
  )
})

test('the plan runs a few conversations at once, not all of them', async () => {
  let running = 0
  let most = 0
  const session = async () => {
    most = Math.max(most, ++running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    running--
    return { value: {}, usage, lookups: [] }
  }
  const client = reviewer({ budgetUSD: 50, credentials: ['plan'], session })
  await Promise.all(Array.from({ length: 12 }, () => client.converse({ ...conversation(), kind: 'verify' }, dialogue)))
  assert.equal(most, config.plan.concurrent)
  assert.equal(client.metrics().calls, 12)
})

test('batches that wait for the whole-change pass hold no place it needs on the plan', async () => {
  // A limit too small for any batch, and room for the pass: the batches can only wait for it.
  let running = 0
  let most = 0
  const session = async () => {
    most = Math.max(most, ++running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    running--
    return { value: { done: true }, usage, lookups: [] }
  }
  const client = reviewer({ budgetUSD: 3, credentials: ['plan'], session })
  const batches = Array.from({ length: config.plan.concurrent + 1 }, () =>
    client.converse(conversation(), dialogue).catch((error) => error.reason),
  )
  const pass = client.converse({ ...conversation(), part: 'whole' }, dialogue).finally(() => client.finished())
  const late = new Promise((resolve) => setTimeout(resolve, 2000, 'the pass never got a place'))
  assert.deepEqual(await Promise.race([pass, late]), { done: true })
  assert.deepEqual(await Promise.all(batches), Array(config.plan.concurrent + 1).fill('budget'))
  assert.equal(most, 1)
})

/** A repository with one commit, and a `claude` command that is the test stand-in. */
function sandbox(t) {
  const temp = mkdtempSync(join(tmpdir(), 'review-plan-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], {
      cwd: temp,
      encoding: 'utf8',
    }).trim()
  git('init', '-q', '-b', 'main')
  writeFileSync(join(temp, 'a.py'), 'value = 1\n')
  git('add', 'a.py')
  git('commit', '-q', '-m', 'first')
  const command = join(temp, 'claude')
  writeFileSync(command, `#!/bin/sh\nexec node "${join(import.meta.dirname, 'fixtures/claude.mjs')}" "$@"\n`)
  chmodSync(command, 0o755)
  return { temp, command, merge: git('rev-parse', 'HEAD'), gitDir: join(temp, '.git') }
}

test('a plan conversation starts the CLI with the token only, no built-in tool and the two lookups', async (t) => {
  const { temp, command, merge, gitDir } = sandbox(t)
  env.ANTHROPIC_API_KEY = 'test-only-api-key'
  t.after(() => delete env.ANTHROPIC_API_KEY)
  const session = planSession({ merge, gitDir, token: 'test-only-token', temp, command })
  const schema = { type: 'object' }
  const ask = {
    kind: 'review',
    system: 'The rules',
    content: 'Review this\n[{"id":4}]',
    schema,
    model: 'claude-opus-5-5',
    maxUSD: 2.126,
  }
  const result = await session(ask)
  assert.deepEqual(result.value, { checked: [4], findings: [] })
  assert.deepEqual(result.usage, {
    input_tokens: 100_000,
    output_tokens: 1000,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  })
  assert.deepEqual(result.lookups, [{ name: 'read_file', input: { path: 'a.py', first: 1, last: 5 } }])

  const seen = JSON.parse(readFileSync(join(temp, 'claude-seen.jsonl'), 'utf8'))
  assert.equal(seen.prompt, ask.content)
  // Of this process's environment the CLI gets the path only: no API key, which the CLI would
  // use before the token, and no other secret of the job.
  assert.deepEqual(
    Object.keys(seen.env)
      .filter((name) => !['PWD', 'SHLVL', '_', 'OLDPWD', '__CF_USER_TEXT_ENCODING'].includes(name))
      .sort(),
    [
      'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
      'CLAUDE_CODE_OAUTH_TOKEN',
      'DISABLE_AUTOUPDATER',
      'DISABLE_TELEMETRY',
      'HOME',
      'PATH',
    ],
  )
  assert.equal(seen.env.CLAUDE_CODE_OAUTH_TOKEN, 'test-only-token')
  // An empty home and working folder: no setting or instruction file is loaded.
  assert.match(seen.env.HOME, /plan-/)
  assert.equal(seen.cwd.endsWith(seen.env.HOME.split('/').pop()), true)
  const flag = (name) => seen.args[seen.args.indexOf(name) + 1]
  assert.equal(seen.args[0], '-p')
  assert.equal(flag('--tools'), '')
  assert.equal(flag('--allowedTools'), 'mcp__repository__read_file,mcp__repository__search')
  assert.equal(flag('--model'), 'claude-opus-5-5')
  assert.equal(flag('--json-schema'), JSON.stringify(schema))
  assert.equal(flag('--max-budget-usd'), '2.13')
  assert.equal(readFileSync(flag('--system-prompt-file'), 'utf8'), 'The rules')
  for (const name of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence'])
    assert.ok(seen.args.includes(name), name)
  assert.ok(!seen.args.includes('--bare') && !seen.args.some((arg) => /skip-permissions/.test(arg)))

  // The lookup server answers the protocol's first messages and reads the merge commit, with
  // neither credential in its environment.
  const [initialized, listed, read] = seen.replies
  assert.equal(initialized.result.protocolVersion, '2025-06-18')
  assert.deepEqual(
    listed.result.tools.map((tool) => [tool.name, typeof tool.inputSchema]),
    [
      ['read_file', 'object'],
      ['search', 'object'],
    ],
  )
  assert.deepEqual(read.result, { content: [{ type: 'text', text: '1\tvalue = 1\n2\t' }] })
  // The conversation's folder, with its configuration, is gone afterwards.
  assert.deepEqual(
    readdirSync(temp).filter((name) => name.startsWith('plan-') && !name.endsWith('.txt')),
    [],
  )

  writeFileSync(join(temp, 'FAKE_CLAUDE'), 'limit')
  await assert.rejects(session(ask), {
    message: 'Claude plan: its usage limit is reached',
    reason: 'limit',
    stop: true,
  })
  writeFileSync(join(temp, 'FAKE_CLAUDE'), 'hang')
  const impatient = planSession({ merge, gitDir, token: 'test-only-token', temp, command, timeout: 1500 })
  const late = await impatient(ask).catch((error) => error)
  assert.deepEqual([late.message, late.reason, late.usage], ['Claude plan: no answer in time', undefined, undefined])
  const missing = planSession({ merge, gitDir, token: 'test-only-token', temp, command: join(temp, 'absent') })
  await assert.rejects(missing(ask), {
    message: 'Claude plan: the claude command is not installed',
    reason: 'provider',
  })
})

test('the lookup server refuses other tools, ignores notifications and stops after its share of calls', (t) => {
  const { temp, merge, gitDir } = sandbox(t)
  const log = join(temp, 'lookups.jsonl')
  const message = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params })
  const search = { name: 'search', arguments: { pattern: 'value', paths: '.' } }
  const lines = [
    'not json',
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    message(1, 'tools/call', { name: 'bash', arguments: { command: 'id' } }),
    message(2, 'resources/list'),
    message(3, 'ping'),
    ...Array.from({ length: 229 }, (_, i) => message(10 + i, 'tools/call', search)),
  ]
  const served = spawnSync(process.execPath, [join(import.meta.dirname, 'lookups.mjs')], {
    env: { PATH: process.env.PATH, MERGE_SHA: merge, GIT_DIR: gitDir, LOOKUP_LOG: log },
    encoding: 'utf8',
    input: lines.join('\n'),
    maxBuffer: 64 * 1024 * 1024,
  })
  const replies = served.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(replies.length, 232)
  assert.deepEqual(replies[0], {
    jsonrpc: '2.0',
    id: 1,
    result: { content: [{ type: 'text', text: 'Unknown tool.' }], isError: true },
  })
  assert.equal(replies[1].error.code, -32601)
  assert.deepEqual(replies[2].result, {})
  const text = (reply) => reply.result.content[0].text
  assert.equal(text(replies[3]), 'a.py:1:value = 1')
  // 19 rounds of 12 lookups, as on the API path.
  assert.equal(text(replies[3 + 227]), 'a.py:1:value = 1')
  assert.equal(text(replies[3 + 228]), 'No lookups are left. Answer now.')
  const logged = readFileSync(log, 'utf8').trim().split('\n')
  assert.equal(logged.length, 228)
  assert.deepEqual(JSON.parse(logged[0]), { name: 'search', input: { pattern: 'value', paths: '.' } })
})

test('the lookup server reads a file as it was in the base, and logs that it did', (t) => {
  const { temp, merge, gitDir } = sandbox(t)
  const log = join(temp, 'lookups.jsonl')
  const git = (...args) =>
    execFileSync('git', ['--git-dir', gitDir, '-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], {
      encoding: 'utf8',
    }).trim()
  // The same files as the base, then a merge that drops them: only the base still holds a.py.
  const empty = git('hash-object', '-t', 'tree', '-w', '/dev/null')
  const head = git('commit-tree', empty, '-p', merge, '-m', 'head')
  const snapshot = git('commit-tree', empty, '-p', merge, '-p', head, '-m', 'snapshot')
  const ask = (id, extra) => {
    const params = { name: 'read_file', arguments: { path: 'a.py', first: 1, last: 1, ...extra } }
    return JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params })
  }
  const served = spawnSync(process.execPath, [join(import.meta.dirname, 'lookups.mjs')], {
    env: { PATH: process.env.PATH, MERGE_SHA: snapshot, GIT_DIR: gitDir, LOOKUP_LOG: log },
    encoding: 'utf8',
    input: [ask(1, { version: 'base' }), ask(2, { version: 'merged' }), ask(3, { version: 'HEAD' })].join('\n'),
  })
  const texts = served.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line).result.content[0].text)
  assert.deepEqual(texts, ['1\tvalue = 1', 'Not found or not readable.', 'Not found or not readable.'])
  const logged = readFileSync(log, 'utf8').trim().split('\n')
  assert.deepEqual(
    logged.map((line) => JSON.parse(line).input.version),
    ['base', undefined, undefined],
  )
})
