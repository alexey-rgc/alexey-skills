import assert from 'node:assert/strict'
import test from 'node:test'
import { reviewer } from './claude.mjs'
import config from './config.mjs'
import { arrange, prepare } from './credentials.mjs'
import { dialogue as claudeDialogue } from './explore.mjs'
import { summary } from './format.mjs'
import { answer, collect, dialogue } from './openai.mjs'
import { hoursToReset } from './plan.mjs'

// No test may reach a provider.
const offline = async () => assert.fail('A test reached the network')
globalThis.fetch = offline
const at = (text) => new Date(`${text}Z`)
const stream = (events) => new Response(events.map((event) => `data: ${JSON.stringify(event)}\n`).join(''))
const refused = (status, error) => new Response(JSON.stringify({ error }), { status })
const conversation = (look = () => 'text') => ({
  look,
  content: 'question',
  kind: 'review',
  system: 'rules',
  schema: { type: 'object' },
})
const keys = { ANTHROPIC_API_KEY: 'a', ANTHROPIC_API_KEY_2: 'a2', OPENROUTER_API_KEY: 'r', OPENAI_API_KEY: 'o' }
const labels = (list) => list.map(({ label }) => label)

test('the config names each secret once, with a known provider, a routed name and a price', () => {
  const secrets = config.credentials.map(({ secret }) => secret)
  assert.equal(new Set(secrets).size, secrets.length)
  for (const secret of secrets) assert.match(secret, /^[A-Z][A-Z0-9_]+$/)
  const made = prepare(
    config.credentials.map((credential) => ({ ...credential, label: credential.secret })),
    {
      env: Object.fromEntries(secrets.map((secret) => [secret, 'k'])),
      model: 'claude-opus-5-5',
      target: 'main',
      session: () => async () => ({}),
    },
  )
  assert.equal(made.length, secrets.length)
  assert.ok(['failover', 'rotate'].includes(config.rotation))
  for (const model of Object.keys(config.prices)) assert.match(config.openrouter.models[model], /^anthropic\//)
  for (const model of Object.values(config.openai.model)) assert.ok(config.openai.prices[model], model)
})

test('failover keeps the order of the list, and a secret that is not set is skipped', () => {
  assert.deepEqual(labels(arrange(at('2026-12-16T09:00:00'), keys)), [
    'Anthropic API key',
    'Anthropic API key 2',
    'OpenRouter key',
    'OpenAI API key',
  ])
  // A second key keeps its number when the first one is not set.
  assert.deepEqual(labels(arrange(at('2026-12-16T09:00:00'), { ANTHROPIC_API_KEY_2: 'a2' })), ['Anthropic API key 2'])
  assert.deepEqual(arrange(at('2026-12-16T09:00:00'), { ANTHROPIC_API_KEY: '', OTHER: 'x' }), [])
  // The run number changes nothing here.
  assert.deepEqual(
    labels(arrange(at('2026-12-16T09:00:00'), { ...keys, GITHUB_RUN_NUMBER: '7' })),
    labels(arrange(at('2026-12-16T09:00:00'), keys)),
  )
})

test('rotation starts each run on the next credential and keeps the others as its backups', () => {
  const rotating = { ...config, rotation: 'rotate' }
  const first = (run) =>
    labels(arrange(at('2026-12-16T09:00:00'), { ...keys, GITHUB_RUN_NUMBER: String(run) }, rotating))
  assert.deepEqual(first(8), ['Anthropic API key', 'Anthropic API key 2', 'OpenRouter key', 'OpenAI API key'])
  assert.deepEqual(first(9), ['Anthropic API key 2', 'OpenRouter key', 'OpenAI API key', 'Anthropic API key'])
  assert.deepEqual(first(11), ['OpenAI API key', 'Anthropic API key', 'Anthropic API key 2', 'OpenRouter key'])
  // A re-run has the number of its run: it starts where the stopped attempt did.
  assert.deepEqual(first(9), first(9))
  assert.deepEqual(labels(arrange(at('2026-12-16T09:00:00'), keys, rotating)), first(0))
})

test('a Claude plan goes first only in the last hours before its own weekly reset', () => {
  // 2026-12-17 is a Thursday.
  assert.equal(hoursToReset(at('2026-12-17T08:30:00'), 'Thursday 09:00'), 0.5)
  assert.equal(hoursToReset(at('2026-12-17T09:00:00'), 'Thursday 09:00'), 0)
  assert.equal(hoursToReset(at('2026-12-17T10:00:00'), 'Thursday 09:00'), 167)
  const set = { ANTHROPIC_API_KEY: 'a', CLAUDE_CODE_OAUTH_TOKEN: 't', CLAUDE_CODE_OAUTH_TOKEN_2: 't2' }
  const plans = (weeklyReset, second) => ({
    ...config,
    plan: { ...config.plan, weeklyReset, firstHours: 48 },
    credentials: config.credentials.map((credential) =>
      credential.secret === 'CLAUDE_CODE_OAUTH_TOKEN_2' && second ? { ...credential, weeklyReset: second } : credential,
    ),
  })
  const order = (time, ...given) => labels(arrange(at(time), set, plans(...given)))
  assert.deepEqual(order('2026-12-15T09:00:00', 'Thursday 09:00'), [
    'Claude plan',
    'Claude plan 2',
    'Anthropic API key',
  ])
  assert.deepEqual(order('2026-12-15T08:59:00', 'Thursday 09:00'), [
    'Anthropic API key',
    'Claude plan',
    'Claude plan 2',
  ])
  assert.deepEqual(order('2026-12-17T10:00:00', 'Thursday 09:00'), [
    'Anthropic API key',
    'Claude plan',
    'Claude plan 2',
  ])
  // The second plan resets on its own day: only the one near its reset moves to the front.
  assert.deepEqual(order('2026-12-16T12:00:00', 'Monday 09:00', 'Thursday 09:00'), [
    'Claude plan 2',
    'Anthropic API key',
    'Claude plan',
  ])
  // An unset or unreadable reset leaves the order of the list.
  for (const weeklyReset of ['', 'Thursday', 'Someday 09:00', 'Thursday 24:00', 'Thursday 09:60'])
    assert.deepEqual(order('2026-12-16T09:00:00', weeklyReset), ['Anthropic API key', 'Claude plan', 'Claude plan 2'])
  // Near its reset a plan leads under rotation too.
  const rotating = { ...plans('Thursday 09:00'), rotation: 'rotate' }
  assert.equal(
    labels(arrange(at('2026-12-16T09:00:00'), { ...set, GITHUB_RUN_NUMBER: '3' }, rotating))[0],
    'Claude plan',
  )
})

test('each provider is asked its own way, and an unknown one stops the run before any call', () => {
  const session = (token) => `session of ${token}`
  const given = { env: { ...keys, CLAUDE_CODE_OAUTH_TOKEN: 't' }, model: 'claude-sonnet-5-5', target: 'part', session }
  const made = prepare(arrange(at('2026-12-16T09:00:00'), given.env), given)
  const [first, , plan, router, gpt] = made
  assert.deepEqual(Object.keys(first), ['label', 'send'])
  assert.deepEqual(plan, { label: 'Claude plan', session: 'session of t' })
  assert.deepEqual(
    [router.model, router.extra, router.dialogue],
    ['anthropic/claude-sonnet-5.5', { provider: { only: ['anthropic'] } }, undefined],
  )
  assert.deepEqual(
    [gpt.model, gpt.price, gpt.dialogue],
    [config.openai.model.part, config.openai.prices[config.openai.model.part], dialogue],
  )
  assert.throws(() => prepare([{ provider: 'other', secret: 'X', label: 'x' }], given), /Unknown provider/)
  assert.throws(
    () => prepare([{ provider: 'openrouter', secret: 'OPENROUTER_API_KEY' }], { ...given, model: 'm' }),
    /No OpenRouter name is configured for m/,
  )
})

test('OpenRouter gets the same request with its key, its model name and Anthropic as the only provider', async (t) => {
  const seen = []
  const replies = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return replies.shift()
  })
  const env = { OPENROUTER_API_KEY: 'router-key' }
  const credentials = () =>
    prepare(arrange(at('2026-12-16T09:00:00'), env), { env, model: 'claude-opus-5-5', target: 'main' })
  // OpenRouter sends comment lines while it waits, and a stream may carry a data line that is
  // no JSON object: neither is an event.
  const events = [
    { type: 'message_start', message: { usage: { input_tokens: 1000, output_tokens: 0 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '{"checked":[1]}' } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 100 } },
    { type: 'message_stop' },
  ]
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n`)
  replies.push(new Response([': OPENROUTER PROCESSING\n', 'data: [PING]\n', ...lines].join('\n')))
  const client = reviewer({ budgetUSD: 20, credentials: credentials() })
  assert.deepEqual(await client.converse(conversation(), claudeDialogue), { checked: [1] })
  const [{ url, headers, body }] = seen
  assert.equal(url, 'https://openrouter.ai/api/v1/messages')
  assert.deepEqual(headers, { authorization: 'Bearer router-key', 'content-type': 'application/json' })
  assert.deepEqual(
    [body.model, body.provider, body.stream, body.output_config.effort, body.tools.length],
    ['anthropic/claude-opus-5.5', { only: ['anthropic'] }, true, 'high', 2],
  )
  // Billed at the Claude model's own prices: 1,000 input and 100 output tokens of Opus.
  assert.deepEqual(client.metrics().ran, ['OpenRouter key (anthropic/claude-opus-5.5)'])
  assert.equal(client.metrics().reportedUSD, 0.006)

  // No credit, and the key's own limit: each ends the credential, unbilled, without a retry.
  const failure = async (status, error) => {
    replies.push(refused(status, error))
    const lone = reviewer({ budgetUSD: 20, credentials: credentials() })
    const caught = await lone.converse(conversation(), claudeDialogue).then(assert.fail, (error) => error)
    return [caught.message, caught.reason, lone.metrics().exhausted, lone.metrics().reservedUSD]
  }
  assert.deepEqual(await failure(402, { type: 'billing_error', message: 'Insufficient credits' }), [
    'OpenRouter: no credit is left',
    'credentials',
    true,
    0,
  ])
  assert.deepEqual(await failure(403, { type: 'permission_error', message: 'Key limit exceeded' }), [
    "OpenRouter: the key's limit or a guardrail refused the request (permission_error)",
    'credentials',
    true,
    0,
  ])
  assert.equal(seen.length, 3)
})

// One reply of the Responses API, as its stream.
const response = (output, usage, status = 'completed', details) => [
  { type: 'response.created', response: { status: 'in_progress' } },
  ...output.map((item, output_index) => ({ type: 'response.output_item.done', output_index, item })),
  {
    type: status === 'completed' ? 'response.completed' : 'response.incomplete',
    response: { status, incomplete_details: details, usage },
  },
]
const message = (value) => ({
  type: 'message',
  role: 'assistant',
  content: [{ type: 'output_text', text: JSON.stringify(value) }],
})
const reasoning = { type: 'reasoning', id: 'rs_1', encrypted_content: 'sealed' }
const lookup = {
  type: 'function_call',
  call_id: 'call_1',
  name: 'read_file',
  arguments: '{"path":"a.py","first":1,"last":2}',
}

test('an OpenAI key runs the same review through the Responses API, lookups included', async (t) => {
  const seen = []
  const usage = { input_tokens: 10_000, input_tokens_details: { cached_tokens: 6000 }, output_tokens: 500 }
  const replies = [response([reasoning, lookup], usage), response([reasoning, message({ checked: [1] })], usage)]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return stream(replies.shift())
  })
  const env = { OPENAI_API_KEY: 'openai-key' }
  const credentials = prepare(arrange(at('2026-12-16T09:00:00'), env), {
    env,
    model: 'claude-opus-5-5',
    target: 'main',
  })
  const client = reviewer({ budgetUSD: 20, credentials })
  const looked = []
  const progress = []
  const look = (call) => {
    looked.push(call)
    return '1\tvalue = 1'
  }
  const value = await client.converse(
    { ...conversation(look), progress: (line) => progress.push(line) },
    claudeDialogue,
  )
  assert.deepEqual(value, { checked: [1] })
  // The lookup is the reviewer's own, with the call in the form every path records.
  assert.deepEqual(looked, [{ name: 'read_file', input: { path: 'a.py', first: 1, last: 2 } }])
  assert.deepEqual(progress, ['answered after 1 lookups'])
  const [first, second] = seen
  assert.equal(first.url, 'https://api.openai.com/v1/responses')
  assert.deepEqual(first.headers, { authorization: 'Bearer openai-key', 'content-type': 'application/json' })
  const { model, input, tools, text, reasoning: effort, store, stream: streamed, max_output_tokens: most } = first.body
  assert.deepEqual([model, effort, store, streamed, most], ['gpt-6.2-sol', { effort: 'high' }, false, true, 32_768])
  // The rules lead the conversation, so that every call of the run reads them from the cache.
  assert.deepEqual(input, [
    { role: 'developer', content: 'rules' },
    { role: 'user', content: 'question' },
  ])
  assert.deepEqual(
    tools.map((tool) => [tool.type, tool.name, tool.strict, tool.parameters.additionalProperties]),
    [
      ['function', 'read_file', true, false],
      ['function', 'search', true, false],
    ],
  )
  assert.deepEqual(text, { format: { type: 'json_schema', name: 'answer', schema: { type: 'object' }, strict: true } })
  // Nothing is stored there: the second turn carries the first, the model's reasoning included.
  assert.deepEqual(second.body.input.slice(2), [
    reasoning,
    lookup,
    { type: 'function_call_output', call_id: 'call_1', output: '1\tvalue = 1' },
  ])
  // Cached tokens are part of OpenAI's input count: each token is priced once, at its own rate.
  // Twice 4,000 fresh and 6,000 cached input tokens and 500 output tokens of gpt-6.2-sol.
  const metrics = client.metrics()
  assert.deepEqual([metrics.calls, metrics.ran], [2, ['OpenAI API key (gpt-6.2-sol)']])
  assert.equal(metrics.reportedUSD, 2 * (4000 * 2 + 6000 * 0.1 + 500 * 10) * 1e-6)
  assert.match(
    summary(
      {
        ...metrics,
        findings: [],
        missing: [],
        errors: [],
        covered: [],
        parts: [],
        complete: true,
        reused: { batch: 0, partial: 0, whole: 0, verify: 0 },
        model: 'claude-opus-5-5',
        budgetUSD: 20,
      },
      [],
    ),
    /\n\nRan on OpenAI API key \(gpt-6\.2-sol\)\.\n\n/,
  )
})

test('a request above the long-context size is reserved and billed at the long rates', async () => {
  const price = config.openai.prices['gpt-6.2-sol']
  const long = { input_tokens: 300_000, input_tokens_details: { cached_tokens: 100_000 }, output_tokens: 1000 }
  const send = async () => collect(response([message({})], long)[Symbol.iterator]())
  const client = reviewer({
    budgetUSD: 20,
    credentials: [{ label: 'OpenAI API key', send, dialogue, model: 'm', price }],
  })
  await client.converse(conversation(), claudeDialogue)
  assert.equal(client.metrics().reportedUSD, (200_000 * 4 + 100_000 * 0.2 + 1000 * 15) * 1e-6)
  // 700,000 bytes are estimated above the size: the reservation uses the long rates, so a run
  // of USD 2.2 has room for it and one of USD 2.1 does not.
  const big = { ...conversation(), content: 'x'.repeat(700_000) }
  const room = (budgetUSD) =>
    reviewer({ budgetUSD, credentials: [{ label: 'k', send, dialogue, model: 'm', price }] }).converse(
      { ...big, kind: 'verify' },
      claudeDialogue,
    )
  await assert.rejects(room(2.1), { reason: 'budget' })
  assert.deepEqual(await room(2.3), {})
})

test('an OpenAI refusal says why: credit and limits end the credential, a bad request only its call', async (t) => {
  const answers = []
  const fetched = t.mock.method(globalThis, 'fetch', async () => refused(...answers.shift()))
  const env = { OPENAI_API_KEY: 'k' }
  const failure = async (status, error) => {
    answers.push([status, error])
    const credentials = prepare(arrange(at('2026-12-16T09:00:00'), env), {
      env,
      model: 'claude-opus-5-5',
      target: 'main',
    })
    const client = reviewer({ budgetUSD: 20, credentials })
    const caught = await client.converse(conversation(), claudeDialogue).then(assert.fail, (error) => error)
    return [caught.message, caught.reason, client.metrics().reservedUSD]
  }
  // The monthly credit of a ChatGPT plan is used up: HTTP 429, and no wait gets past it.
  assert.deepEqual(await failure(429, { type: 'insufficient_quota', code: 'credit_balance_exhausted', message: 'x' }), [
    'OpenAI: no credit is left',
    'credentials',
    0,
  ])
  assert.deepEqual(await failure(429, { type: 'x', code: 'project_spend_limit_exceeded', message: 'x' }), [
    "OpenAI: the project's spend limit is reached",
    'credentials',
    0,
  ])
  assert.deepEqual(await failure(401, { type: 'invalid_request_error', code: 'invalid_api_key', message: 'x' }), [
    'OpenAI: the API key was refused (invalid_request_error)',
    'credentials',
    0,
  ])
  assert.deepEqual(await failure(404, { type: 'invalid_request_error', code: 'model_not_found', message: 'x' }), [
    'OpenAI: the model was not found or this key may not use it (invalid_request_error)',
    'credentials',
    0,
  ])
  const bad = await failure(400, { type: 'invalid_request_error', code: 'invalid_schema', message: 'Invalid schema' })
  assert.deepEqual(bad, ['OpenAI HTTP 400 invalid_request_error: Invalid schema', undefined, 0])
  assert.equal(fetched.mock.callCount(), 5)
})

test('an OpenAI reply that is cut off, refused, failed or malformed is an error', async () => {
  const read = (events) => collect(events[Symbol.iterator]())
  const usage = { input_tokens: 10, output_tokens: 1 }
  const cut = await read(response([], usage, 'incomplete', { reason: 'max_output_tokens' }))
  assert.throws(() => answer(cut), /Unfinished model response: max_output_tokens/)
  const declined = { type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }
  assert.throws(() => answer({ status: 'completed', output: [declined] }), /Unfinished model response: refusal/)
  const prose = { type: 'message', content: [{ type: 'output_text', text: 'not json' }] }
  assert.throws(() => answer({ status: 'completed', output: [prose] }), /Invalid JSON response/)
  await assert.rejects(read([{ type: 'response.created' }]), /OpenAI stream ended early/)
  await assert.rejects(read([{ type: 'error', code: 'server_error' }]), /OpenAI stream: server_error/)
  const failed = (code) => [{ type: 'response.failed', response: { error: { code } } }]
  await assert.rejects(read(failed('server_error')), (error) => error.reason === undefined)
  // The credit ran out while the reply was written: the next credential takes over.
  await assert.rejects(read(failed('credit_balance_exhausted')), { reason: 'credit', stop: true })
  // A reply without usage cannot be billed: the run stops instead of guessing.
  const unbilled = await read(response([message({})], undefined))
  const send = async () => unbilled
  const client = reviewer({ budgetUSD: 20, credentials: [{ label: 'k', send, dialogue }] })
  await assert.rejects(client.converse(conversation(), claudeDialogue), /Missing usage data/)
})

test('lookups are bounded on OpenAI too: a round, a conversation, and then an answer is demanded', async () => {
  const usage = { input_tokens: 10, output_tokens: 1 }
  const many = Array.from({ length: 14 }, (_, i) => ({ ...lookup, call_id: `c${i}` }))
  const bodies = []
  const send = async (body) => {
    bodies.push(structuredClone(body))
    return collect(response(many, usage)[Symbol.iterator]())
  }
  const client = reviewer({ budgetUSD: 20, credentials: [{ label: 'k', send, dialogue }] })
  let looked = 0
  const look = () => {
    looked++
    return 'text'
  }
  await assert.rejects(client.converse(conversation(look), claudeDialogue), /Ran out of lookups/)
  assert.equal(bodies.length, 20)
  assert.equal(looked, 20 * 12)
  const outputs = bodies[1].input.filter((item) => item.type === 'function_call_output')
  assert.equal(outputs.filter((item) => item.output === 'Not run: too many lookups at once.').length, 2)
  // Before the last round the model is told to answer.
  assert.deepEqual(bodies[19].input.at(-1), { role: 'user', content: 'No lookups are left. Answer now.' })
  assert.notDeepEqual(bodies[18].input.at(-1), { role: 'user', content: 'No lookups are left. Answer now.' })
})

test('keys of three providers back each other up in the order of the list', async (t) => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    const host = new URL(url).host
    asked.push(host)
    if (host === 'api.anthropic.com')
      return refused(402, { type: 'billing_error', message: 'Your credit balance is too low' })
    if (host === 'openrouter.ai') return refused(401, { type: 'authentication_error', message: 'No auth' })
    return stream(response([message({ checked: [1] })], { input_tokens: 1000, output_tokens: 100 }))
  })
  const env = { ANTHROPIC_API_KEY: 'a', OPENROUTER_API_KEY: 'r', OPENAI_API_KEY: 'o' }
  const lines = []
  const credentials = prepare(arrange(at('2026-12-16T09:00:00'), env), {
    env,
    model: 'claude-opus-5-5',
    target: 'main',
  })
  const client = reviewer({ budgetUSD: 20, credentials, log: (line) => lines.push(line) })
  assert.deepEqual(await client.converse(conversation(), claudeDialogue), { checked: [1] })
  assert.deepEqual(await client.converse(conversation(), claudeDialogue), { checked: [1] })
  // A credential that failed is not asked again in this run.
  assert.deepEqual(asked, ['api.anthropic.com', 'openrouter.ai', 'api.openai.com', 'api.openai.com'])
  assert.deepEqual(lines, [
    'Anthropic: no credit is left. Continuing on the OpenRouter key',
    'OpenRouter: the API key was refused (authentication_error). Continuing on the OpenAI API key',
  ])
  const metrics = client.metrics()
  assert.deepEqual(metrics.ran, ['OpenAI API key (gpt-6.2-sol)'])
  assert.deepEqual(metrics.switched, [
    'Anthropic: no credit is left',
    'OpenRouter: the API key was refused (authentication_error)',
  ])
  assert.equal(metrics.exhausted, false)
})
