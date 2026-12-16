const env = process.env
const model = 'claude-opus-5-5'
// Thinking counts as output: at high effort a lower limit cuts replies off.
const maxTokens = 32_768
// Microdollars per token of Opus 5.5, and the most one run may reserve or spend.
const price = { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 }
const budget = 12_000_000
// Measured on PR 10: 0.44 tokens a byte. The margin keeps a reservation above the bill.
const tokensPerByte = 0.5
const retryable = new Set([429, 500, 502, 503, 504, 529])

export const text = { type: 'string' }
export const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
function stop(message) {
  throw Object.assign(Error(message), { stop: true })
}

async function* serverEvents(body) {
  let buffer = ''
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) if (line.startsWith('data:')) yield JSON.parse(line.slice(5))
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
export async function assemble(events, started = () => {}) {
  let message
  for await (const event of events) {
    if (event.type === 'error') throw Error(`Anthropic stream: ${event.error?.type}`)
    if (event.type === 'message_stop') return message
    if (event.type === 'message_start') {
      message = { ...event.message, content: [], usage: { ...event.message.usage } }
      started()
    } else handle[event.type]?.(message, event)
  }
  throw Error('Anthropic stream ended early')
}

async function request(body, started) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      redirect: 'error',
      // Streaming keeps the connection alive, so a long reply is not cut off.
      signal: AbortSignal.timeout(600_000),
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ...body, stream: true }),
    })
    if (response.ok) return assemble(serverEvents(response.body), started)
    await response.body?.cancel()
    if (!retryable.has(response.status) || attempt === 4) stop(`Anthropic HTTP ${response.status}`)
    const seconds = Number(response.headers.get('retry-after')) || 5 * 2 ** attempt
    await pause(Math.min(seconds, 60) * 1000)
  }
}

function billed({ usage }) {
  const counts = [usage?.input_tokens, usage?.output_tokens]
  if (!counts.every((n) => Number.isSafeInteger(n) && n >= 0)) stop('Missing usage data')
  return Math.ceil(
    counts[0] * price.input +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      counts[1] * price.output,
  )
}

/** One metered client for the run. Calls that share `system` and `tools` share a cache. */
export function reviewer(send = request) {
  let reserved = 0,
    calls = 0,
    spent = 0
  const pending = new Set()
  const warm = new Map()

  async function admit(cost) {
    while (reserved + cost > budget) {
      if (!pending.size) stop('Run budget exhausted')
      await Promise.race(pending)
    }
  }
  async function metered(body, started) {
    const cost = Math.ceil(Buffer.byteLength(JSON.stringify(body)) * tokensPerByte) * price.cacheWrite
    const reservation = cost + maxTokens * price.output
    await admit(reservation)
    // Reserving and counting happen in one step: no call can spend another's reservation.
    reserved += reservation
    calls++
    const { promise: settled, resolve: release } = Promise.withResolvers()
    pending.add(settled)
    try {
      const reply = await send(body, started)
      const cost = billed(reply)
      reserved += cost - reservation
      spent += cost
      return reply
    } finally {
      pending.delete(settled)
      release()
    }
  }
  /** The first call of a kind writes the cache. The others wait until its reply begins. */
  async function ask({ kind, system, messages, schema, tools }) {
    const body = {
      model,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages,
      output_config: { effort: 'high', format: { type: 'json_schema', schema } },
      ...(tools && { tools, cache_control: { type: 'ephemeral' } }),
    }
    const first = warm.get(kind)
    if (first) {
      await first
      return metered(body)
    }
    const { promise, resolve } = Promise.withResolvers()
    warm.set(kind, promise)
    try {
      return await metered(body, resolve)
    } finally {
      resolve()
    }
  }
  return { ask, metrics: () => ({ calls, reservedUSD: reserved / 1e6, reportedUSD: spent / 1e6 }) }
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
