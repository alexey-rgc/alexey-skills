// A stand-in for the Claude CLI in tests. It records how it was started, makes one lookup
// through the MCP server it was given, and answers in the CLI's JSON. `FAKE_CLAUDE` in the
// record's folder says how to fail instead.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2)
const after = (flag) => args[args.indexOf(flag) + 1]
const prompt = readFileSync(0, 'utf8')
const folder = dirname(process.env.HOME)
const mode = existsSync(join(folder, 'FAKE_CLAUDE')) ? readFileSync(join(folder, 'FAKE_CLAUDE'), 'utf8').trim() : ''

const { repository } = JSON.parse(readFileSync(after('--mcp-config'), 'utf8')).mcpServers
const request = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params })
const served = spawnSync(repository.command, repository.args, {
  env: repository.env,
  encoding: 'utf8',
  input: [
    request(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {} }),
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    request(2, 'tools/list'),
    request(3, 'tools/call', { name: 'read_file', arguments: { path: 'a.py', first: 1, last: 5 } }),
  ].join('\n'),
})
const replies = served.stdout
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))

appendFileSync(
  join(folder, 'claude-seen.jsonl'),
  `${JSON.stringify({ args, env: process.env, cwd: process.cwd(), prompt, replies })}\n`,
)

const modelUsage = {
  [after('--model')]: {
    inputTokens: 100_000,
    outputTokens: 1000,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
  },
}
const result = (fields) => console.log(JSON.stringify({ type: 'result', modelUsage, ...fields }))
if (mode === 'limit') {
  result({ subtype: 'success', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 9am.' })
  process.exit(1)
}
if (mode === 'hang') await new Promise((resolve) => setTimeout(resolve, 60_000))

const whole = prompt.startsWith('This is the whole change')
const units = whole || !prompt.includes('\n[') ? [] : JSON.parse(prompt.slice(prompt.indexOf('\n[') + 1))
result({
  subtype: 'success',
  is_error: false,
  result: '',
  structured_output: { checked: units.map((unit) => unit.id), findings: [] },
})
