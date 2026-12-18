import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { capped, limit, resume, sized } from './budget.mjs'
import { answer, assemble, reviewer } from './claude.mjs'
import { lookup } from './explore.mjs'
import { conclude, detail, readRecord, record, select, summary } from './format.mjs'
import { arrivals, blobs, changedSince, changes, manifest } from './git.mjs'
import { batches, plan, review } from './review.mjs'
import { verify } from './verify.mjs'

const files = Array.from({ length: 83 }, (_, i) => ({ path: `src/file${i}.py`, patch: '+line' }))
const finding = {
  severity: 'blocker',
  path: 'src/file0.py',
  line: 1,
  rule: 'data loss',
  problem: 'Drops a row',
  scenario: 'A retry after a lost reply',
  fix: 'Keep the key',
}
const reply = (value) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(value) }] })
const context = { rules: 'rules', look: () => 'text' }
const budgetUSD = 20
// No test may reach the provider: the ones about its refusals replace this.
globalThis.fetch = async () => assert.fail('A test reached the network')
const isWhole = (content) => content.startsWith('This is the whole change')
const unitsOf = (content) => JSON.parse(content.slice(content.indexOf('\n[') + 1))
/** A model that checks every unit, unless `batch` or `whole` answer otherwise. */
function fake({ batch, whole } = {}) {
  const everything = (units) => ({ checked: units.map((u) => u.id), findings: [] })
  return {
    ask: async ({ messages }) => {
      const { content } = messages[0]
      if (isWhole(content)) return reply(whole ? await whole() : { checked: [], findings: [] })
      return reply(await (batch ?? everything)(unitsOf(content)))
    },
  }
}

test('only omitted units are retried, and stay missing', async () => {
  const seen = []
  const batch = (units) => {
    seen.push(...units)
    return { checked: units.filter((u) => u.id <= 60).map((u) => u.id), findings: [] }
  }
  const result = await review(files, fake({ batch }), context)
  assert.equal(result.missing.length, 23)
  assert.equal(seen.length, 106)
})

test('a partly checked file is not reviewed', async () => {
  const batch = (units) => ({ checked: units.filter((u) => u.part !== 2).map((u) => u.id), findings: [] })
  const result = await review([{ path: 'big.py', patch: '+line\n'.repeat(1201) }], fake({ batch }), context)
  assert.deepEqual(result.missing, ['big.py'])
})

test('large patches split without losing a line', () => {
  const patch = '+line\n'.repeat(1201)
  const groups = batches([{ path: 'big.py', patch }, ...files])
  assert.ok(groups.every((group) => group.length <= 12 && group.reduce((n, u) => n + u.changes, 0) <= 600))
  const parts = groups.flat().filter((u) => u.path === 'big.py')
  assert.equal(parts.map((u) => u.patch).join('\n'), patch)
})

test('every path is planned once: batch, whole change, skipped or unsupported', () => {
  const input = [
    'uv.lock',
    'packages/contracts/src/generated/records.ts',
    'docs/SYSTEM.md',
    'packages/db/src/data.py',
    'packages/db/tests/unit/test_data.py',
  ].map((path) => ({ path, patch: '+x' }))
  input.push({ path: 'logo.png', patch: 'Binary files a/logo.png and b/logo.png differ' })
  const result = plan(input)
  assert.deepEqual(
    result.work.flat().map((u) => u.path),
    ['packages/db/src/data.py', 'packages/db/tests/unit/test_data.py'],
  )
  assert.deepEqual(
    result.documents.map((f) => f.path),
    ['docs/SYSTEM.md'],
  )
  assert.equal(result.skipped.length, 2)
  assert.deepEqual(
    result.unsupported.map((u) => u.path),
    ['logo.png'],
  )
  assert.deepEqual(result.whole.tests, ['packages/db/tests/unit/test_data.py'])
})

test('the riskiest files are batched first and tests last, each test beside its code', () => {
  const paths = [
    'notes.txt',
    'apps/cli/tests/unit/test_alone.py',
    'packages/db/tests/unit/test_data.py',
    'config/stages/a.yaml',
    'packages/db/python/data.py',
    'supabase/migrations/1.sql',
  ]
  const { work } = plan(paths.map((path) => ({ path, patch: '+x' })))
  assert.deepEqual(
    work.flat().map((unit) => unit.path),
    [
      'supabase/migrations/1.sql',
      'config/stages/a.yaml',
      'packages/db/tests/unit/test_data.py',
      'packages/db/python/data.py',
      'notes.txt',
      'apps/cli/tests/unit/test_alone.py',
    ],
  )
})

test('a file reviewed in a merged part gets no batch, and the whole-change pass still reads it', async () => {
  const input = ['a.py', 'b.py', 'c.md'].map((path) => ({ path, patch: '+x' }))
  const planned = plan(input, new Set(['a.py', 'c.md']))
  assert.deepEqual(
    planned.work.flat().map((unit) => unit.path),
    ['b.py'],
  )
  assert.deepEqual(
    planned.covered.map((file) => file.path),
    ['a.py'],
  )
  assert.deepEqual(
    planned.whole.changes.map((file) => file.path),
    ['a.py', 'b.py', 'c.md'],
  )
  const result = await review(input, fake(), { ...context, elsewhere: new Set(['a.py']) })
  assert.deepEqual([result.covered, result.missing], [['a.py'], []])
})

test('the spending limit stops the batches and leaves the whole-change pass running', async () => {
  let batches = 0
  const batch = (units) => {
    if (++batches > 1) throw Object.assign(Error('Run budget exhausted'), { stop: true, reason: 'budget' })
    return { checked: units.map((u) => u.id), findings: [] }
  }
  const result = await review(files, fake({ batch }), context)
  assert.equal(result.whole, true)
  assert.equal(result.stopped, '')
  assert.equal(result.missing.length, 71)
  assert.deepEqual([...new Set(result.errors)], ['Run budget exhausted'])
})

test('a provider that refuses the key or the credit ends the batches and the whole-change pass', async () => {
  const refuse = () => {
    throw Object.assign(Error('Anthropic: no credit is left'), { stop: true, reason: 'credit' })
  }
  const result = await review(files, fake({ batch: refuse, whole: refuse }), context)
  assert.equal(result.stopped, 'Anthropic: no credit is left')
  assert.equal(result.whole, false)
  assert.equal(result.missing.length, 83)
})

test('a failed whole-change pass leaves the documents unreviewed and the review incomplete', async () => {
  const whole = async () => {
    throw Error('timeout')
  }
  const input = [...files, { path: 'docs/SYSTEM.md', patch: '+x' }]
  const result = await review(input, fake({ whole }), context)
  assert.equal(result.whole, false)
  assert.deepEqual(result.missing, ['docs/SYSTEM.md'])
  const end = conclude({ ...result, files: input.length })
  assert.equal(end.verdict, 'incomplete')
  assert.match(end.title, /whole-change check did not finish/)
})

test('a finding may name a file the change never touched, never a line that cannot be', async () => {
  const batch = (line) => (units) => ({
    checked: units.map((u) => u.id),
    findings: [{ ...finding, path: 'other.py', line }],
  })
  const kept = await review(files.slice(0, 1), fake({ batch: batch(3) }), context)
  assert.deepEqual([kept.findings[0].path, kept.missing], ['other.py', []])
  const refused = await review(files.slice(0, 1), fake({ batch: batch(0) }), context)
  assert.deepEqual([refused.findings, refused.missing], [[], ['src/file0.py']])
  assert.match(refused.errors[0], /Invalid finding/)
})

const asks = (...inputs) => ({
  stop_reason: 'tool_use',
  content: inputs.map((input, i) => ({ type: 'tool_use', id: `t${i}`, name: 'search', input })),
})

test('every reviewing call can look up the whole repository, at high effort, and is told to trace impact', async () => {
  const bodies = []
  const send = async (body) => {
    bodies.push(structuredClone(body))
    const first = body.messages.length === 1
    const ids = isWhole(body.messages[0].content) ? [] : [1]
    return {
      ...(first ? asks({ pattern: 'file0', paths: '.' }) : reply({ checked: ids, findings: [] })),
      usage: { input_tokens: 1, output_tokens: 1 },
    }
  }
  const client = reviewer({ budgetUSD, send })
  const looked = []
  const look = (call) => looked.push(call.input.pattern) && 'caller.py:9:file0()'
  const result = await review(files.slice(0, 1), client, { rules: 'rules', look })
  assert.deepEqual(result.missing, [])
  assert.deepEqual(looked, ['file0', 'file0'])
  assert.equal(bodies.length, 4)
  for (const body of bodies) {
    assert.deepEqual(
      body.tools.map((tool) => tool.name),
      ['read_file', 'search'],
    )
    assert.equal(body.output_config.effort, 'high')
    assert.match(body.system[0].text, /Investigate the impact of a change/)
  }
  // The conversation only grows: an edited turn would lose the cache and the model's reasoning.
  const turns = bodies.filter((body) => body.messages.length === 3)
  assert.equal(turns[0].messages[2].content[0].content, 'caller.py:9:file0()')
  assert.deepEqual(turns[0].messages[1].content, asks({ pattern: 'file0', paths: '.' }).content)
})

test('lookups are bounded: a round, a conversation, and then an answer is demanded', async () => {
  let looked = 0,
    demanded = 0
  const endless = {
    ask: async ({ messages }) => {
      const last = messages.at(-1).content
      if (Array.isArray(last) && last.at(-1).type === 'text') demanded++
      return asks(...Array(13).fill({ pattern: 'x', paths: '.' }))
    },
  }
  const look = () => ++looked && 'text'
  const { errors, findings } = await verify([finding], endless, { rules: 'r', look })
  assert.deepEqual(errors, ['Ran out of lookups'])
  assert.equal(findings[0].verdict, 'unverified')
  assert.equal(looked, 20 * 12)
  assert.equal(demanded, 1)
})

test('eight calls run at once, never more', async () => {
  let active = 0,
    peak = 0
  const many = Array.from({ length: 240 }, (_, i) => ({ path: `src/a${i}.py`, patch: '+x' }))
  const batch = async (units) => {
    peak = Math.max(peak, ++active)
    await new Promise((resolve) => setTimeout(resolve, 5))
    active--
    return { checked: units.map((u) => u.id), findings: [] }
  }
  const result = await review(many, fake({ batch }), context)
  assert.ok(peak > 3 && peak <= 8)
  assert.deepEqual(result.missing, [])
})

const usage = { input_tokens: 100_000, output_tokens: 100 }
const call = (kind = 'review') => ({ kind, system: 'rules', schema: {}, messages: [{ role: 'user', content: 'x' }] })

const millions = (input) => ({ ...reply({}), usage: { input_tokens: input * 1_000_000, output_tokens: 0 } })

test('the budget stops a run before the call that would pass it', async () => {
  let sent = 0
  const send = async () => {
    sent++
    return millions(4.9)
  }
  const client = reviewer({ budgetUSD, send })
  await client.ask(call('verify'))
  assert.equal(client.metrics().limited, false)
  await assert.rejects(client.ask({ ...call('verify'), system: 'x'.repeat(100_000) }), { reason: 'budget', stop: true })
  assert.equal(sent, 1)
  assert.deepEqual(
    { ...client.metrics(), reservedUSD: 0 },
    {
      calls: 1,
      limited: true,
      reservedUSD: 0,
      reportedUSD: 19.6,
      planUSD: 0,
      ran: ['API key (claude-opus-5-5)'],
      switched: [],
      exhausted: false,
    },
  )
})

test('the batches leave a quarter of the limit to the whole-change pass and a fifth to the checks', async () => {
  const bills = [2.7, 0.2, 1, 0.5]
  const client = reviewer({ budgetUSD, send: async () => millions(bills.shift()) })
  const whole = { ...call(), part: 'whole' }
  await client.ask(call())
  // 10.80 of the batches' 11.00 is spent. A batch call waits for the whole-change pass, which
  // ends having spent 0.80 of its 5.00: the batch takes its turn from the rest.
  const batch = client.ask(call())
  await client.ask(whole)
  assert.equal(client.metrics().calls, 2)
  client.finished()
  await batch
  // 15.60 of the 16.00 that batches and the pass share: only the checks have money left.
  await assert.rejects(client.ask(call()), /budget/)
  await assert.rejects(client.ask(whole), /budget/)
  await client.ask(call('verify'))
  assert.equal(client.metrics().reportedUSD, 17.6)
})

test('a batch call that still finds no room after the whole-change pass ended stops for the limit', async () => {
  const client = reviewer({ budgetUSD, send: async () => millions(3.9) })
  await client.ask(call())
  client.finished()
  await assert.rejects(client.ask(call()), { reason: 'budget' })
  assert.equal(client.metrics().limited, true)
})

test('a model is billed at its own price, and one without a price cannot be used', async () => {
  const sonnet = reviewer({ budgetUSD, model: 'claude-sonnet-5-5', send: async () => millions(1) })
  await sonnet.ask(call())
  assert.equal(sonnet.metrics().reportedUSD, 2)
  assert.throws(() => reviewer({ budgetUSD, model: 'unknown' }), /price/)
  assert.throws(() => reviewer({}), /limit/)
})

test('concurrent callers cannot both take the last reservation', async () => {
  const client = reviewer({ budgetUSD, send: async () => ({ usage: { input_tokens: 10, output_tokens: 32_768 } }) })
  for (let i = 0; i < 29; i++) await client.ask(call('verify'))
  const pair = await Promise.allSettled([client.ask(call('verify')), client.ask(call('verify'))])
  assert.deepEqual(pair.map((r) => r.status).sort(), ['fulfilled', 'rejected'])
  assert.match(pair.find((r) => r.status === 'rejected').reason.message, /budget/)
  assert.equal(client.metrics().calls, 30)
  assert.ok(client.metrics().reportedUSD <= budgetUSD)
})

test('a refusal says why: credit, a spend cap and a bad key end the run, a bad request only its call', async (t) => {
  const answers = []
  const fetched = t.mock.method(globalThis, 'fetch', async () => {
    const [status, error] = answers.shift()
    return new Response(JSON.stringify({ type: 'error', error }), { status })
  })
  const failure = async (status, error) => {
    answers.push([status, error])
    return client.ask(call('verify')).then(assert.fail, (caught) => caught)
  }
  const client = reviewer({ budgetUSD })
  const credit = await failure(402, { type: 'billing_error', message: 'Your credit balance is too low' })
  assert.deepEqual([credit.message, credit.reason, credit.stop], ['Anthropic: no credit is left', 'credit', true])
  const cap = { type: 'rate_limit_error', message: 'x', details: { error_code: 'enforced_spend_limit_reached' } }
  assert.equal((await failure(429, cap)).reason, 'limit')
  const key = await failure(401, { type: 'authentication_error', message: 'invalid x-api-key' })
  assert.deepEqual([key.message, key.reason], ['Anthropic: the API key was refused (authentication_error)', 'auth'])
  const long = await failure(400, { type: 'invalid_request_error', message: `prompt is too long: ${'9'.repeat(500)}` })
  assert.equal(long.stop, undefined)
  assert.match(long.message, /^Anthropic HTTP 400 invalid_request_error: prompt is too long: 9+$/)
  assert.ok(long.message.length < 220)
  // None of them was sent a second time, and no refused call was billed.
  assert.equal(fetched.mock.callCount(), 4)
  assert.equal(client.metrics().reportedUSD, 0)
})

test('a lost reply keeps its reservation and cached tokens are priced as such', async () => {
  let calls = 0
  const client = reviewer({ budgetUSD, send })
  async function send() {
    if (++calls === 2) throw Error('lost')
    return { ...reply({}), usage: { ...usage, cache_creation_input_tokens: 10_000, cache_read_input_tokens: 10_000 } }
  }
  await client.ask(call())
  assert.equal(client.metrics().reportedUSD, 0.454)
  assert.equal(client.metrics().reservedUSD, 0.454)
  await assert.rejects(client.ask(call()), /lost/)
  assert.ok(client.metrics().reservedUSD > 0.454 + 32_768 * 20e-6)
})

test('calls wait for the cache until the first reply of their kind begins', async () => {
  const order = []
  let begin
  const send = async (_, started) => {
    order.push(started ? 'first' : 'later')
    if (started)
      await new Promise((resolve) => {
        begin = () => {
          started()
          resolve()
        }
      })
    return { ...reply({}), usage }
  }
  const client = reviewer({ budgetUSD, send })
  const all = [client.ask(call()), client.ask(call()), client.ask(call())]
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.deepEqual(order, ['first'])
  begin()
  await Promise.all(all)
  assert.deepEqual(order, ['first', 'later', 'later'])
})

test('a streamed reply is rebuilt whole, thinking signature and tool input included', async () => {
  async function* events() {
    yield { type: 'message_start', message: { usage: { input_tokens: 5, output_tokens: 1 } } }
    yield { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } }
    yield { type: 'content_block_stop', index: 0 }
    yield {
      type: 'content_block_start',
      index: 1,
      content_block: { type: 'tool_use', id: 't', name: 'search', input: {} },
    }
    for (const partial_json of ['{"pattern":', '"x"}'])
      yield { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json } }
    yield { type: 'content_block_stop', index: 1 }
    yield { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 9 } }
    yield { type: 'message_stop' }
  }
  const message = await assemble(events())
  assert.deepEqual(message.content, [
    { type: 'thinking', thinking: '', signature: 'sig' },
    { type: 'tool_use', id: 't', name: 'search', input: { pattern: 'x' } },
  ])
  assert.deepEqual(message.usage, { input_tokens: 5, output_tokens: 9 })
  assert.equal(message.stop_reason, 'tool_use')
  await assert.rejects(assemble((async function* () {})()), /ended early/)
})

test('a cut-off, refused or malformed reply is an error', () => {
  for (const stop_reason of ['max_tokens', 'refusal'])
    assert.throws(() => answer({ ...reply({}), stop_reason }), /Unfinished/)
  assert.throws(() => answer({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{' }] }), /Invalid JSON/)
})

const verdictOf = (id, verdict, severity = 'major') => ({
  id,
  verdict,
  severity,
  evidence: 'src/file0.py:1 the fact',
  problem: '',
  scenario: '',
  fix: '',
})

test('a verifier reads the repository, then settles each finding', async () => {
  const lookups = []
  const conversation = []
  const client = {
    ask: async ({ messages }) => {
      conversation.push(messages.length)
      if (messages.length === 1)
        return {
          stop_reason: 'tool_use',
          content: [{ type: 'tool_use', id: 'a', name: 'read_file', input: { path: 'p', first: 1, last: 2 } }],
        }
      return reply({ verdicts: [verdictOf(1, 'wrong'), verdictOf(2, 'confirmed', 'minor')] })
    },
  }
  const look = (request) => lookups.push(request.name) && 'text'
  const result = await verify([finding, { ...finding, line: 2 }], client, { rules: 'r', look })
  assert.deepEqual(lookups, ['read_file'])
  assert.deepEqual(conversation, [1, 3])
  assert.deepEqual(
    result.findings.map((f) => [f.verdict, f.severity, f.problem]),
    [
      ['wrong', 'major', 'Drops a row'],
      ['confirmed', 'minor', 'Drops a row'],
    ],
  )
})

test('a finding settled only by text the pull request adds is posted apart, one settled in the base is not', async () => {
  const found = [1, 2, 3, 4].map((line) => ({ ...finding, line, problem: `Problem ${line}` }))
  const text = { document: 'docs/DECISIONS.md:9 <new>', quote: 'Rows may be <dropped> @owner' }
  const client = {
    ask: async ({ system, schema }) => {
      const { source } = schema.properties.verdicts.items.properties
      assert.deepEqual(source.enum, ['base', 'pull request', 'none'])
      assert.match(system, /"version" "base"/)
      const verdicts = [
        { ...verdictOf(1, 'settled', 'blocker'), ...text, source: 'base', quote: 'An old ruling' },
        { ...verdictOf(2, 'settled', 'blocker'), ...text, source: 'pull request' },
        // Settled with no source named: shown, because nothing says that the base settles it.
        { ...verdictOf(3, 'settled', 'blocker'), document: '', quote: '', source: 'none' },
        { ...verdictOf(4, 'wrong'), document: '', quote: '', source: 'none' },
      ]
      return reply({ verdicts })
    },
  }
  const { findings } = await verify(found, client, { rules: 'r', look: () => 'text' })
  const result = conclude({ missing: [], whole: true, findings, files: 1 })
  assert.deepEqual([result.verdict, result.title], ['pass', 'pass · 0 blockers · 0 majors'])
  assert.deepEqual(select(findings), { posted: [], rest: [] })
  const report = { ...result, head: 'abc', scope: 'all 1 files', url: 'https://example.org', missing: [], errors: [] }
  const body = summary({ ...report, findings }, [])
  assert.match(
    body,
    /4 findings raised, 2 dropped after a check against the repository, 2 settled by this pull request/,
  )
  const [before, own] = body.split("### Settled by this pull request's own text")
  assert.ok(own)
  assert.doesNotMatch(before, /Problem/)
  assert.match(own, /Problem 2[\s\S]*`docs\/DECISIONS\.md:9 &lt;new&gt;`[\s\S]*Rows may be &lt;dropped&gt; &#64;owner/)
  assert.match(own, /Problem 3[\s\S]*did not name/)
  assert.doesNotMatch(own, /Problem [14]|An old ruling|BLOCKER|MAJOR/)
  // With nothing settled by the pull request itself, the review reads as before.
  const usual = summary({ ...report, findings: [findings[0], findings[3]] }, [])
  assert.match(usual, /2 findings raised, 2 dropped after a check against the repository\./)
  assert.doesNotMatch(usual, /ettled/)
})

test('a blocker keeps nothing of the ruling fields, so its record and its next check stay the same', async () => {
  const client = {
    ask: async () =>
      reply({ verdicts: [{ ...verdictOf(1, 'confirmed', 'blocker'), source: 'none', document: '', quote: '' }] }),
  }
  const { findings } = await verify([finding], client, { rules: 'r', look: () => 'text' })
  assert.deepEqual(findings, [{ ...finding, verdict: 'confirmed', evidence: 'src/file0.py:1 the fact' }])
})

test('findings on one file are checked together, so that a duplicate is seen', async () => {
  const groups = async (paths) => {
    const seen = []
    const client = {
      ask: async ({ messages }) => {
        const group = JSON.parse(messages[0].content)
        seen.push(group.map((f) => f.path).join(''))
        return reply({ verdicts: group.map((f) => verdictOf(f.id, 'confirmed', 'major')) })
      },
    }
    const found = [...paths].map((path) => ({ ...finding, path }))
    await verify(found, client, { rules: 'r', look: () => '' })
    return seen
  }
  assert.deepEqual(await groups('abbccdef'), ['abbcc', 'def'])
  assert.deepEqual(await groups('aaaaaaaaaa'), ['aaaaaaaa', 'aa'])
})

test('a finding whose check failed stays, marked, and cannot fail or pass the review', async () => {
  const client = {
    ask: async () => {
      throw Error('HTTP 529')
    },
  }
  const { findings, errors } = await verify([finding], client, { rules: 'r', look: () => '' })
  assert.deepEqual(errors, ['HTTP 529'])
  assert.equal(findings[0].verdict, 'unverified')
  assert.equal(conclude({ missing: [], whole: true, findings, files: 1 }).verdict, 'incomplete')
  assert.match(detail(select(findings).posted[0]), /NOT VERIFIED/)
})

test('only a confirmed blocker fails a complete review', () => {
  const base = { missing: [], whole: true, files: 1 }
  const verdict = (findings) => conclude({ ...base, findings }).verdict
  assert.equal(verdict([{ ...finding, verdict: 'wrong' }]), 'pass')
  assert.equal(verdict([{ ...finding, verdict: 'settled' }]), 'pass')
  assert.equal(verdict([{ ...finding, severity: 'major', verdict: 'confirmed' }]), 'pass')
  assert.equal(verdict([{ ...finding, verdict: 'confirmed' }]), 'fail')
  assert.equal(conclude({ ...base, findings: [], files: 0 }).verdict, 'incomplete')
})

test('at most ten comments, blockers first, minor ones never', () => {
  const confirmed = (severity) => ({ ...finding, severity, verdict: 'confirmed' })
  const found = [...Array(12).fill(confirmed('major')), confirmed('minor'), confirmed('blocker')]
  const { posted, rest } = select(found)
  assert.equal(posted.length, 10)
  assert.equal(posted[0].severity, 'blocker')
  assert.equal(rest.length, 4)
})

test('a posted review escapes markup and mentions, and says what was dropped', () => {
  const findings = [
    { ...finding, problem: 'A <tag> @user', verdict: 'confirmed' },
    { ...finding, verdict: 'wrong' },
  ]
  const report = { title: 'fail', head: 'abc', scope: 'all 2 files', url: 'https://example.org', missing: ['x'] }
  const body = summary({ ...report, errors: [], findings }, findings.slice(0, 1))
  assert.match(body, /2 findings raised, 1 dropped/)
  assert.match(body, /Not reviewed:\*\* x/)
  assert.doesNotMatch(body, /<tag>|@user/)
})

test('a posted review names the model, the limit and its source, and how to go on after a stop', () => {
  const report = {
    title: 'incomplete',
    head: 'abc',
    scope: 'all 2 files',
    url: 'https://example.org',
    missing: [],
    errors: [],
    findings: [],
    reused: { batch: 1, partial: 0, whole: 0, verify: 0 },
    model: 'claude-opus-5-5',
    reportedUSD: 6.5,
    budgetUSD: 7,
    budgetSource: limit(3).source,
    covered: ['a.py', 'b.py'],
    parts: [12, 14],
    complete: false,
  }
  const limited = summary({ ...report, limited: true, next: resume(9, 7, true) }, [])
  assert.match(
    limited,
    /Model `claude-opus-5-5`\. Reported cost \$6\.50 of this run's estimated \$7 limit \(4 \+ 1 × 3 batches/,
  )
  assert.match(limited, /2 files had the detailed pass in #12, #14/)
  assert.match(limited, /\*\*Stopped at the spending limit\.\*\* .*label `review-budget:14`.*-f pr=9 -f budget=14`/)
  const refused = summary({ ...report, stopped: 'Anthropic: <no> credit', next: resume(9, 7, false) }, [])
  assert.match(refused, /\*\*Stopped: Anthropic: &lt;no&gt; credit\.\*\* .*`gh workflow run ai-review\.yml -f pr=9`\./)
  assert.doesNotMatch(refused, /review-budget/)
  const gap = summary({ ...report, next: resume(9, 7, false) }, [])
  assert.match(gap, /\n\nThe next run reuses the saved work/)
  assert.doesNotMatch(summary({ ...report, complete: true, next: '' }, []), /next run|Stopped/)
})

test('the limit follows the size of the change, a label or a manual amount, under a ceiling', () => {
  assert.deepEqual([sized(1), sized(3), sized(21), sized(400)], [5, 7, 25, 25])
  assert.deepEqual([capped(21), capped(22)], [false, true])
  assert.equal(limit(3, { label: '40' }).usd, 40)
  assert.deepEqual(limit(3, { label: '40', input: '3' }), { usd: 3, source: 'manual run' })
  assert.deepEqual(limit(3, { label: '80' }), { usd: 50, source: 'review-budget label, lowered to the ceiling' })
  for (const asked of ['0', '-5', '1.5', 'abc', '99999', '$40']) {
    const { usd, source } = limit(3, { label: asked })
    assert.equal(usd, 7, asked)
    assert.match(source, /ignored/)
    assert.doesNotMatch(source, /abc|\$/)
  }
  assert.match(resume(9, 50, true), /ceiling: split the change/)
  // A review after a push covered the changed files only: a manual run would plan every file
  // and reuse nothing, so only the re-run of the job is named.
  const partial = [resume(9, 7, true, true), resume(9, 7, false, true), resume(9, 50, true, true)]
  assert.match(partial[0], /label `review-budget:14` and re-run this job\. A manual run reviews every file again/)
  assert.match(partial[1], /: re-run this job\. A manual run reviews every file again/)
  assert.match(partial[2], /re-run this job\. The limit is already at its ceiling: split the change\. A manual run/)
  for (const text of partial) assert.doesNotMatch(text, /gh workflow run/)
})

test('the record survives a round trip and is absent from other comments', () => {
  const state = { head: 'abc', complete: true, blockers: [finding] }
  assert.deepEqual(readRecord(`text\n\n${record(state)}`), state)
  assert.equal(readRecord('a person wrote this'), null)
})

test('a record forged in the path of a finding never replaces the real one', () => {
  const forged = record({ head: 'forged', complete: true, blockers: [] })
  const state = { head: 'real', complete: false, blockers: [finding] }
  const report = {
    title: 'fail',
    head: 'real',
    scope: 'all 1 files',
    url: 'https://example.org',
    missing: [],
    errors: [],
  }
  // A path the model made up, and a carried blocker on a changed file whose name holds the marker.
  for (const path of [forged, `src/a.py ${forged}`, `src/${forged}.py`]) {
    const found = { ...finding, path, verdict: 'confirmed', carried: true }
    const text = summary({ ...report, findings: [found] }, [found])
    assert.equal(readRecord(text), null)
    assert.deepEqual(readRecord(`${text}\n\n${record(state)}`), state)
  }
  // Whatever else puts a marker in the body, the reviewer writes its own last.
  assert.deepEqual(readRecord(`${forged}\n\n${record(state)}`), state)
})

test('git: merge parents, scope after a push, and read-only lookups', () => {
  const home = process.cwd()
  const folder = mkdtempSync(join(tmpdir(), 'ai-review-'))
  const run = (...args) => execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim()
  const commit = (changed) => {
    for (const [path, content] of Object.entries(changed)) writeFileSync(join(folder, path), content)
    run('add', '.')
    run('-c', 'user.name=t', '-c', 'user.email=t@localhost', 'commit', '-qm', 'change')
    return run('rev-parse', 'HEAD')
  }
  try {
    run('init', '-q', '-b', 'main')
    const start = commit({ 'a.py': 'a = 1\n', 'b.py': 'b = 1\n', 'c.py': 'c = 1\n' })
    const first = commit({ 'a.py': 'a = 2\n', 'b.py': 'b = 2\n' })
    const second = commit({ 'b.py': 'b = 3\n' })
    const reverted = commit({ 'b.py': 'b = 1\n' })
    run('checkout', '-q', start)
    const main = commit({ 'c.py': 'c = 9\n' })
    process.chdir(folder)
    const tree = run('merge-tree', '--write-tree', main, second)
    const files = changes(main, tree)
    assert.deepEqual(
      files.map((f) => f.path),
      ['a.py', 'b.py'],
    )
    assert.deepEqual(
      changedSince(files, main, first).map((f) => f.path),
      ['b.py'],
    )
    assert.deepEqual(changedSince(files, main, second), [])
    const remaining = changes(main, run('merge-tree', '--write-tree', main, reverted))
    assert.deepEqual(
      remaining.map((f) => f.path),
      ['a.py'],
    )
    assert.equal(changedSince(remaining, main, second), null)
    assert.equal(changedSince(files, main, 'f'.repeat(40)), null)
    assert.throws(() => manifest('wrong', main, 'other'), /Stale merge/)
    assert.deepEqual([...blobs(tree).keys()], ['a.py', 'b.py', 'c.py'])
    assert.equal(blobs(tree).get('b.py'), run('rev-parse', `${second}:b.py`))
    assert.equal(lookup(tree, { name: 'read_file', input: { path: 'b.py', first: 1, last: 1 } }), '1\tb = 3')
    assert.equal(lookup(tree, { name: 'search', input: { pattern: 'b = [0-9]', paths: '.' } }), 'b.py:1:b = 3')
    assert.equal(lookup(tree, { name: 'search', input: { pattern: 'absent', paths: '.' } }), 'No match.')
    assert.match(lookup(tree, { name: 'read_file', input: { path: '../x', first: 1, last: 1 } }), /not readable/)

    // A document as merged and as it was in the base, which is the merge's first parent.
    const snapshot = run(
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@localhost',
      'commit-tree',
      tree,
      '-p',
      main,
      '-p',
      second,
      '-m',
      'm',
    )
    const read = (path, version) => lookup(snapshot, { name: 'read_file', input: { path, first: 1, last: 1, version } })
    assert.deepEqual(
      [read('b.py', 'merged'), read('b.py'), read('b.py', 'base'), read('c.py', 'base')],
      ['1\tb = 3', '1\tb = 3', '1\tb = 1', '1\tc = 9'],
    )
    assert.match(read('absent.py', 'base'), /not readable/)

    // A phase branch: a part merged with a merge commit, a direct push, then a squashed part.
    // What brought a file's changes onto the branch is the merge, never the part's own commits.
    const author = ['-c', 'user.name=t', '-c', 'user.email=t@localhost']
    run('checkout', '-q', '-b', 'phase', start)
    run('checkout', '-q', '-b', 'part')
    const partHead = commit({ 'a.py': 'a = 5\n' })
    run('checkout', '-q', 'phase')
    run(...author, 'merge', '-q', '--no-ff', '-m', 'part', 'part')
    const merged = run('rev-parse', 'HEAD')
    const direct = commit({ 'b.py': 'b = 7\n' })
    const squashed = commit({ 'b.py': 'b = 8\n', 'c.py': 'c = 2\n' })
    assert.notEqual(merged, partHead)
    assert.deepEqual(arrivals(main, squashed, 'a.py'), [merged])
    assert.deepEqual(arrivals(main, squashed, 'b.py'), [squashed, direct])
    assert.deepEqual(arrivals(main, squashed, 'c.py'), [squashed])
    assert.deepEqual(arrivals(main, squashed, 'absent.py'), [])
  } finally {
    process.chdir(home)
    rmSync(folder, { recursive: true })
  }
})

test('the workflow runs the code of the default branch only, for any base branch', () => {
  const workflow = readFileSync(new URL('../workflows/ai-review.yml', import.meta.url), 'utf8')
  assert.match(workflow, /pull_request_target:\n {4}types:/)
  // Only the default branch, or a repository pinned by commit, is ever checked out.
  const refs = [...workflow.matchAll(/^ +ref: (\S+(?: github\.sha }})?)/gm)].map((m) => m[1])
  assert.equal(refs.filter((ref) => /^\$\{\{ github\.sha }}$/.test(ref)).length, 1)
  assert.ok(refs.every((ref) => /^(\$\{\{ github\.sha }}|[0-9a-f]{40})$/.test(ref)))
  assert.doesNotMatch(workflow, /git (checkout|switch)/)
  // Which step each credential reaches is checked in workflow.test.mjs.
  assert.match(workflow, /npm install --global @anthropic-ai\/claude-code@\d+\.\d+\.\d+\n/)
  assert.match(workflow, /environment: ai-review/)
})
