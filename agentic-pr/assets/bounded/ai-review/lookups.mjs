// The reviewer's two read-only lookups as an MCP server on standard input and output, for a
// conversation that runs in the Claude CLI. It reads the objects of the merge commit and its
// base only, and writes each call to a file so that the reviewer can record what the model read.
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { lookup, tools } from './explore.mjs'

const { MERGE_SHA: merge, LOOKUP_LOG: log } = process.env
// The API path allows 19 rounds of 12 lookups. The CLI counts rounds itself: this counts calls.
const most = 19 * 12
let calls = 0

const text = (value) => ({ content: [{ type: 'text', text: value }] })

function call({ name, arguments: given = {} }) {
  if (name !== 'read_file' && name !== 'search') return { ...text('Unknown tool.'), isError: true }
  calls++
  if (calls > most) return text('No lookups are left. Answer now.')
  const input =
    name === 'read_file'
      ? {
          path: String(given.path),
          first: Number(given.first) || 1,
          last: Number(given.last) || 400,
          ...(given.version === 'base' && { version: 'base' }),
        }
      : { pattern: String(given.pattern), paths: String(given.paths) }
  appendFileSync(log, `${JSON.stringify({ name, input })}\n`)
  return text(lookup(merge, { name, input }) || 'Empty.')
}

const methods = {
  initialize: ({ protocolVersion }) => ({
    protocolVersion,
    capabilities: { tools: {} },
    serverInfo: { name: 'repository', version: '1' },
  }),
  ping: () => ({}),
  'tools/list': () => ({
    tools: tools.map(({ name, description, input_schema: inputSchema }) => ({ name, description, inputSchema })),
  }),
  'tools/call': call,
}

for await (const line of createInterface({ input: process.stdin })) {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    continue
  }
  // A message without an id is a notification: it gets no answer.
  if (message.id === undefined) continue
  const method = methods[message.method]
  const reply = method
    ? { result: method(message.params ?? {}) }
    : { error: { code: -32601, message: 'Method not found' } }
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, ...reply })}\n`)
}
