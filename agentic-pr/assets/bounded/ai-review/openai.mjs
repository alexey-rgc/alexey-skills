// A GPT model with an OpenAI API key, through the Responses API. The review is the same: the
// reviewer's rules and schema, and the same two read-only lookups as function tools. Only the
// format of the conversation differs from Claude's.
import { maxTokens, refusal, sender } from './claude.mjs'
import { limits, tools } from './explore.mjs'

// The credit of the API account, or the monthly credit a ChatGPT plan grants it, is used up,
// or a spend limit of the organisation, project or key is reached. No wait gets past these.
const used = {
  credit_balance_exhausted: ['credit', 'no credit is left'],
  insufficient_quota: ['credit', 'no credit is left'],
  billing_hard_limit_reached: ['limit', 'the spend limit is reached'],
  organization_spend_limit_exceeded: ['limit', "the organisation's spend limit is reached"],
  organization_usage_limit_exceeded: ['limit', "the organisation's usage limit is reached"],
  project_spend_limit_exceeded: ['limit', "the project's spend limit is reached"],
  api_key_spend_limit_exceeded: ['limit', "the key's spend limit is reached"],
}
const spent = ({ code, type }) => used[code] ?? used[type] ?? null

const integer = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0)
/** Token counts in the names the run's meter reads. OpenAI counts cached and cache-written
 * tokens inside its input tokens: here each is counted once. */
function counted(usage) {
  if (!Number.isSafeInteger(usage?.input_tokens) || !Number.isSafeInteger(usage?.output_tokens)) return undefined
  const read = integer(usage.input_tokens_details?.cached_tokens)
  const written = integer(usage.input_tokens_details?.cache_write_tokens)
  return {
    input_tokens: Math.max(0, usage.input_tokens - read - written),
    cache_read_input_tokens: read,
    cache_creation_input_tokens: written,
    output_tokens: usage.output_tokens,
  }
}

/** Why a reply that failed while it was written ended. One that failed because the credit
 * ran out hands the work to the next credential. */
function failure(response) {
  const code = String(response?.error?.code ?? 'failed').slice(0, 60)
  if (used[code]) return Object.assign(Error(`OpenAI: ${used[code][1]}`), { stop: true, reason: used[code][0] })
  return Error(`OpenAI stream: ${code}`)
}
const last = new Set(['response.completed', 'response.incomplete'])

/** Build the whole reply from its stream: every finished output item, then the status and the
 * usage of the event that ends it. `started` runs once the reply begins. */
export async function collect(events, started = () => {}) {
  const output = []
  for await (const event of events) {
    if (event.type === 'response.created') started()
    if (event.type === 'response.output_item.done') output[event.output_index] = event.item
    if (event.type === 'error') throw Error(`OpenAI stream: ${event.code ?? event.error?.code ?? 'error'}`)
    if (event.type === 'response.failed') throw failure(event.response)
    if (last.has(event.type)) {
      const { status, incomplete_details: details, usage } = event.response ?? {}
      return { status, reason: details?.reason, output: output.filter(Boolean), usage: counted(usage) }
    }
  }
  throw Error('OpenAI stream ended early')
}

/** GPT with an OpenAI API key. A model the key's organisation cannot use is a failure of the
 * credential: the next one takes over. */
export const openai = (key) =>
  sender({
    url: 'https://api.openai.com/v1/responses',
    headers: { authorization: `Bearer ${key}` },
    refuse: refusal('OpenAI', {
      spent,
      statuses: { 404: ['provider', 'the model was not found or this key may not use it'] },
    }),
    read: collect,
  })

const functions = tools.map(({ name, description, input_schema: parameters }) => ({
  type: 'function',
  name,
  description,
  parameters,
  strict: true,
}))

/** The JSON a finished reply holds. A cut-off, refused or malformed one throws. */
export function answer(reply) {
  if (reply.status !== 'completed') throw Error(`Unfinished model response: ${reply.reason ?? reply.status}`)
  const parts = reply.output.filter((item) => item.type === 'message').flatMap((item) => item.content ?? [])
  if (parts.some((part) => part.type === 'refusal')) throw Error('Unfinished model response: refusal')
  try {
    return JSON.parse(
      parts
        .filter((part) => part.type === 'output_text')
        .map((part) => part.text)
        .join(''),
    )
  } catch {
    throw Error('Invalid JSON response')
  }
}

const argumentsOf = (call) => {
  try {
    return JSON.parse(call.arguments)
  } catch {
    return {}
  }
}

/** One question, with lookups until the model answers. `turn` sends one request and meters it.
 * The rules come first and the conversation only grows, so each turn reads the earlier ones
 * from the cache. Nothing is stored at OpenAI: every turn sends the whole conversation, the
 * model's own reasoning items included. */
export async function dialogue(turn, { look, content, progress = () => {}, kind, part, system, schema }) {
  const input = [
    { role: 'developer', content: system },
    { role: 'user', content },
  ]
  let lookups = 0
  for (let round = 1; round <= limits.turns; round++) {
    const body = {
      input,
      tools: functions,
      text: { format: { type: 'json_schema', name: 'answer', schema, strict: true } },
      reasoning: { effort: 'high' },
      max_output_tokens: maxTokens,
      store: false,
      include: ['reasoning.encrypted_content'],
    }
    const reply = await turn({ kind, part, body })
    const calls = reply.output.filter((item) => item.type === 'function_call')
    if (!calls.length) {
      progress(`answered after ${lookups} lookups`)
      return answer(reply)
    }
    if (reply.status !== 'completed') throw Error(`Unfinished model response: ${reply.reason ?? reply.status}`)
    const results = calls.map((call, i) => ({
      type: 'function_call_output',
      call_id: call.call_id,
      output:
        i < limits.calls ? look({ name: call.name, input: argumentsOf(call) }) : 'Not run: too many lookups at once.',
    }))
    lookups += Math.min(calls.length, limits.calls)
    input.push(...reply.output, ...results)
    if (round === limits.turns - 1 || Buffer.byteLength(JSON.stringify(input)) > limits.bytes)
      input.push({ role: 'user', content: 'No lookups are left. Answer now.' })
  }
  throw Error('Ran out of lookups')
}
