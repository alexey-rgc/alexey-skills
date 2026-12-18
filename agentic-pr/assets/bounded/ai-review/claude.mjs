import config from './config.mjs'

const env = process.env
// Thinking counts as output: at high effort a lower limit cuts replies off.
export const maxTokens = 32_768
// Measured on PR 10: 0.44 tokens a byte. The margin keeps a reservation above the bill.
const tokensPerByte = 0.5
const retryable = new Set([429, 500, 502, 503, 504, 529])
// A refusal that no retry and no other call of this run can get past, by HTTP status.
const final = {
  401: ['auth', 'the API key was refused'],
  402: ['credit', 'no credit is left'],
  403: ['auth', 'the API key may not use this model'],
  404: ['request', 'the model was not found'],
}

export const text = { type: 'string' }
export const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** End the run's paid work. `reason` says why in one word, for whoever decides what to do next. */
function stop(message, reason) {
  throw Object.assign(Error(message), { stop: true, reason })
}

/** The events of a streamed reply. Comment lines and end markers that are not JSON are skipped. */
export async function* serverEvents(body) {
  let buffer = ''
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : ''
      if (data.startsWith('{')) yield JSON.parse(data)
    }
  }
}

const grow = {
  text_delta: (block, delta) => {
    block.text += delta.text
  },
  thinking_delta: (block, delta) => {
    block.thinking += delta.thinking
  },
  signature_delta: (block, delta) => {
    block.signature = (block.signature ?? '') + delta.signature
  },
  input_json_delta: (block, delta) => {
    block.json = (block.json ?? '') + delta.partial_json
  },
}
const handle = {
  content_block_start: (message, event) => {
    message.content[event.index] = { ...event.content_block }
  },
  content_block_delta: (message, event) => grow[event.delta.type]?.(message.content[event.index], event.delta),
  content_block_stop: (message, event) => {
    const { json, ...block } = message.content[event.index]
    if (block.type === 'tool_use') block.input = JSON.parse(json || '{}')
    message.content[event.index] = block
  },
  message_delta: (message, event) => {
    Object.assign(message, event.delta)
    Object.assign(message.usage, event.usage)
  },
}

/** Build the whole reply from its stream. `started` runs once the reply begins. */
export async function assemble(events, started = () => {}, name = 'Anthropic') {
  let message
  for await (const event of events) {
    if (event.type === 'error') throw Error(`${name} stream: ${event.error?.type}`)
    if (event.type === 'message_stop') return message
    if (event.type === 'message_start') {
      message = { ...event.message, content: [], usage: { ...event.message.usage } }
      started()
    } else handle[event.type]?.(message, event)
  }
  throw Error(`${name} stream ended early`)
}

/** Why a refused request is not tried again, as an error; nothing when it is. A refused
 * request is not billed, so the error hands its reservation back to the run. `spent` reads a
 * provider's own way of saying that the credit or a spend limit is used up, and `statuses`
 * replaces what an HTTP status means there. */
export function refusal(name, { statuses = {}, spent = () => null } = {}) {
  const table = { ...final, ...statuses }
  const ended = (text, reason) => Object.assign(Error(`${name}: ${text}`), { stop: true, reason, cost: 0 })
  return (status, { type = 'unknown error', message = '', details, code }, attempt) => {
    const used = spent({ status, type, message, details, code })
    if (used) return ended(used[1], used[0])
    if (table[status]) return ended(`${table[status][1]} (${type})`, table[status][0])
    // Any other refusal is about this request alone: the rest of the review goes on.
    if (!retryable.has(status)) return Object.assign(Error(`${name} HTTP ${status} ${type}: ${message}`), { cost: 0 })
    if (attempt === 4) return ended(`HTTP ${status} ${type}, four times in a row`, 'unavailable')
    return null
  }
}

/** One provider's way to send a request and read its streamed reply. A refusal worth another
 * try is tried four times, after the wait the provider names. */
export function sender({ url, headers, refuse, read }) {
  return async function send(body, started) {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        // Streaming keeps the connection alive, so a long reply is not cut off.
        signal: AbortSignal.timeout(600_000),
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, stream: true }),
      })
      if (response.ok) return read(serverEvents(response.body), started)
      const error = refuse(response.status, await problem(response), attempt)
      if (error) throw error
      const seconds = Number(response.headers.get('retry-after')) || 5 * 2 ** attempt
      await pause(Math.min(seconds, 60) * 1000)
    }
  }
}

// The monthly spend cap answers 429 like a rate limit, and no wait gets past it.
const claudeSpent = ({ status, message, details }) =>
  details?.error_code === 'enforced_spend_limit_reached'
    ? ['limit', 'the monthly spend limit is reached']
    : status === 402 || /credit balance/i.test(message)
      ? ['credit', 'no credit is left']
      : null

/** Claude with an Anthropic API key. */
export const anthropic = (key) =>
  sender({
    url: 'https://api.anthropic.com/v1/messages',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    refuse: refusal('Anthropic', { spent: claudeSpent }),
    read: (events, started) => assemble(events, started),
  })

/** Claude with an OpenRouter key, through its endpoint in Anthropic's own format. There a 403
 * is the key's own limit or a guardrail, not a wrong key. */
export const openrouter = (key) =>
  sender({
    url: 'https://openrouter.ai/api/v1/messages',
    headers: { authorization: `Bearer ${key}` },
    refuse: refusal('OpenRouter', {
      spent: claudeSpent,
      statuses: { 403: ['limit', "the key's limit or a guardrail refused the request"] },
    }),
    read: (events, started) => assemble(events, started, 'OpenRouter'),
  })

const request = (body, started) => anthropic(env.ANTHROPIC_API_KEY)(body, started)

/** What an error reply says, cut short: its text is shown in the log and in the review. */
async function problem(response) {
  try {
    const { type, message, details, code } = JSON.parse((await response.text()).slice(0, 4000)).error
    return {
      type: String(type).slice(0, 40),
      message: String(message).slice(0, 160),
      details,
      code: typeof code === 'string' ? code.slice(0, 60) : undefined,
    }
  } catch {
    return {}
  }
}

/** What a reply cost. A price with a `long` part charges its rates for a whole request whose
 * input is above `long.above` tokens. */
function billed({ usage }, price) {
  const counts = [usage?.input_tokens, usage?.output_tokens]
  if (!counts.every((n) => Number.isSafeInteger(n) && n >= 0)) stop('Missing usage data')
  const written = usage.cache_creation_input_tokens ?? 0
  const read = usage.cache_read_input_tokens ?? 0
  const rate = price.long && counts[0] + written + read > price.long.above ? price.long : price
  return Math.ceil(counts[0] * rate.input + written * rate.cacheWrite + read * rate.cacheRead + counts[1] * rate.output)
}

/** A failure of the credential itself, not of one request: the next credential takes over. */
const switchable = new Set(['credit', 'limit', 'auth', 'unavailable', 'provider'])

/** One metered client for the run. Calls that share `system` and `tools` share a cache.
 * The run never reserves or spends more than `budgetUSD`. A call names the part of the work it
 * pays for: the batches stop early enough to leave the shares in `config.hold` for the pass
 * over the whole change and for checking the findings, which may spend whatever is left.
 * Once that pass has ended, `finished()` hands what it did not spend back to the batches.
 * `credentials` are used in their order. Each is `{ label, send }` for a key that is asked turn
 * by turn, or `{ label, session }` for a Claude plan that runs a whole conversation (plan.mjs).
 * It may name its own `model` and `price`, a `dialogue` for a provider that speaks another
 * format (openai.mjs) and `extra` fields for every request. The names `api` and `plan` stand
 * for this client's own `send` and `session`. */
export function reviewer({
  send = request,
  model = config.model.main,
  budgetUSD,
  credentials = ['api'],
  session,
  log = () => {},
}) {
  const price = config.prices[model]
  if (!price) throw Error('No price is configured for this model')
  if (!(budgetUSD > 0)) throw Error('Missing spending limit')
  const budget = budgetUSD * 1_000_000
  const held = { whole: budget * config.hold.whole, verify: budget * config.hold.verify }
  const used = { batch: 0, whole: 0, verify: 0 }
  const short = {
    api: { label: 'API key', send },
    plan: { label: 'Claude plan', session },
  }
  const live = credentials.map((given) => ({ model, price, warm: new Map(), ...(short[given] ?? given) }))
  if (live.some((c) => !c.price)) throw Error('No price is configured for this model')
  const retired = []
  const ran = new Set()
  let calls = 0,
    spent = 0,
    onPlan = 0,
    limited = false
  const pending = new Set()
  // A batch that finds no room waits for the whole-change pass to end before it gives up.
  const whole = Promise.withResolvers()
  const waiting = new Set([whole.promise])
  const reserved = () => used.batch + used.whole + used.verify
  const fits = {
    batch: (cost) =>
      used.batch + cost <= budget - held.whole - held.verify && reserved() + cost <= budget - held.verify,
    whole: (cost) => reserved() + cost <= budget - held.verify,
    verify: (cost) => reserved() + cost <= budget,
  }
  const partOf = (kind) => (kind === 'verify' ? 'verify' : 'batch')
  // An estimate above `long.above` tokens is reserved at the long rates, output included.
  const rates = (value, { long, ...rate }) => {
    const tokens = Math.ceil(Buffer.byteLength(JSON.stringify(value)) * tokensPerByte)
    return { tokens, rate: long && tokens > long.above ? long : rate }
  }
  const inputCost = (value, cost) => {
    const { tokens, rate } = rates(value, cost)
    return tokens * rate.cacheWrite
  }

  /** Hold `reservation` for one piece of paid work, run it and settle what it really cost.
   * Work that fails keeps its reservation, unless its error says what it cost. */
  async function reserve(part, reservation, work) {
    // Recheck on every wake-up. Nothing may yield between the check and reservation.
    while (!fits[part](reservation)) {
      const others = part === 'batch' ? [...pending, ...waiting] : [...pending]
      if (!others.length) {
        limited = true
        stop('Run budget exhausted', 'budget')
      }
      await Promise.race(others)
    }
    used[part] += reservation
    calls++
    const { promise: settled, resolve: release } = Promise.withResolvers()
    pending.add(settled)
    const settle = (cost) => {
      used[part] += cost - reservation
      spent += cost
    }
    try {
      const { value, cost } = await work()
      settle(cost)
      return value
    } catch (error) {
      if (Number.isFinite(error.cost)) settle(error.cost)
      throw error
    } finally {
      pending.delete(settled)
      release()
    }
  }

  const metered = (c, body, part, started) =>
    reserve(part, inputCost(body, c.price) + maxTokens * rates(body, c.price).rate.output, async () => {
      const reply = await c.send({ model: c.model, ...c.extra, ...body }, started)
      ran.add(c)
      return { value: reply, cost: billed(reply, c.price) }
    })

  // At most `config.plan.concurrent` conversations run on the plan at once.
  let running = 0
  const queue = []
  function planned(c, { look, content, progress = () => {}, kind, part = partOf(kind), system, schema }) {
    const reservation = 2 * inputCost([system, content], c.price) + config.plan.conversationUSD * 1_000_000
    const priced = (usage) => {
      const cost = usage ? billed({ usage }, c.price) : 0
      onPlan += cost
      return cost
    }
    // The place is taken after the reservation: a conversation that waits for room in the
    // budget holds no place another one needs to make that room.
    return reserve(part, reservation, async () => {
      if (running >= config.plan.concurrent) await new Promise((resolve) => queue.push(resolve))
      running++
      try {
        const ask = { kind, system, content, schema, model: c.model, maxUSD: reservation / 1_000_000 }
        // A run that failed without saying what it used keeps its reservation.
        const { value, usage, lookups } = await c.session(ask).catch((error) => {
          throw error.usage === undefined ? error : Object.assign(error, { cost: priced(error.usage) })
        })
        // Replayed here so that a batch records what the model read, as on the API path.
        for (const call of lookups) look(call)
        ran.add(c)
        progress(`answered on the plan after ${lookups.length} lookups`)
        return { value, cost: priced(usage) }
      } finally {
        running--
        queue.shift()?.()
      }
    })
  }

  function retire(credential, message) {
    const at = live.indexOf(credential)
    if (at < 0) return
    live.splice(at, 1)
    retired.push(message)
    log(`${message}. ${live.length ? `Continuing on the ${live[0].label}` : 'No credential is left'}`)
  }
  /** One conversation on one credential, in the way that credential is asked. */
  function through(c, conversation, dialogue) {
    if (c.session) return planned(c, conversation)
    if (c.dialogue) return c.dialogue(turn(c), conversation)
    return dialogue((request) => asked(c, request), conversation)
  }
  // The first credential in use that a conversation has not outgrown.
  const first = (outgrown) => live.find((c) => !outgrown.has(c))
  /** What a failed try means: the credential itself failed and is left, or this conversation
   * ran out of turns on it. Any other failure is the conversation's own, and is thrown. */
  function failed(c, error, outgrown) {
    if (switchable.has(error.reason)) return retire(c, error.message)
    if (error.reason !== 'turns') throw error
    outgrown.set(c, error)
    const next = first(outgrown)
    if (next) log(`${error.message}. Asking this one again on the ${next.label}`)
  }
  /** One conversation on the first credential still in use. When the credential itself fails,
   * it is left out for the rest of the run and the conversation starts again on the next one.
   * A conversation that ran out of turns is asked again on the next credential too, but the
   * credential it outgrew stays in use for the others. The run's own spending limit never
   * switches: it stops. */
  async function converse(conversation, dialogue) {
    // The credentials this conversation outgrew, each with the error that said so.
    const outgrown = new Map()
    for (let c = first(outgrown); c; c = first(outgrown)) {
      try {
        return await through(c, conversation, dialogue)
      } catch (error) {
        failed(c, error, outgrown)
      }
    }
    for (const error of outgrown.values()) throw error
    return stop(retired.join('; '), 'credentials')
  }

  /** One request on a credential. The first call of a kind writes the cache there. The others
   * wait until its reply begins. */
  const turn = (c) =>
    async function send({ kind, part = partOf(kind), body }) {
      const first = c.warm.get(kind)
      if (first) {
        await first
        return metered(c, body, part)
      }
      const { promise, resolve } = Promise.withResolvers()
      c.warm.set(kind, promise)
      try {
        return await metered(c, body, part, resolve)
      } finally {
        resolve()
      }
    }
  /** One turn in Anthropic's format. */
  const asked = (c, { kind, part, system, messages, schema, tools }) =>
    turn(c)({
      kind,
      part,
      body: {
        max_tokens: maxTokens,
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages,
        output_config: { effort: 'high', format: { type: 'json_schema', schema } },
        ...(tools && { tools, cache_control: { type: 'ephemeral' } }),
      },
    })
  const [primary] = live
  const ask = (request) => asked(live[0] ?? primary, request)
  function finished() {
    held.whole = 0
    waiting.clear()
    whole.resolve()
  }
  /** `limited` once any call was refused for the spending limit. `planUSD` is the part of the
   * reported cost that ran on a plan and was not billed. `ran` names each credential that
   * answered and its model, `switched` says why a credential was left, and `exhausted` that
   * none remains. */
  const metrics = () => ({
    calls,
    limited,
    reservedUSD: reserved() / 1e6,
    reportedUSD: spent / 1e6,
    planUSD: onPlan / 1e6,
    ran: [...ran].map((c) => `${c.label} (${c.model})`),
    switched: [...retired],
    exhausted: !live.length,
  })
  return { ask, converse, finished, metrics }
}

/** The JSON a finished reply holds. A cut-off, refused or malformed one throws. */
export function answer(reply) {
  if (reply.stop_reason !== 'end_turn') throw Error(`Unfinished model response: ${reply.stop_reason}`)
  const text = reply.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
  try {
    return JSON.parse(text)
  } catch {
    throw Error('Invalid JSON response')
  }
}
