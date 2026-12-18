// A Claude plan as a credential, used through the Claude CLI (`claude -p`) with the token
// of `claude setup-token`. One conversation of the review is one run of the CLI. It gets the
// reviewer's own system prompt and schema, no built-in tool, no settings, and one MCP server
// with the same two read-only lookups the API path has.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const week = 7 * 24

/** Hours from `now` to the next weekly reset written as 'Thursday 09:00', in UTC. Null when
 * none is configured or it cannot be read. */
export function hoursToReset(now, weeklyReset) {
  const found = /^(\w+) (\d{1,2}):(\d{2})$/.exec(weeklyReset.trim().toLowerCase())
  const day = found ? days.indexOf(found[1]) : -1
  if (day < 0 || Number(found[2]) > 23 || Number(found[3]) > 59) return null
  const at = day * 24 + Number(found[2]) + Number(found[3]) / 60
  const here = now.getUTCDay() * 24 + now.getUTCHours() + now.getUTCMinutes() / 60
  return (((at - here) % week) + week) % week
}

// A conversation that ran out of turns says so: the API path can ask it again, since its last
// round tells the model to answer.
const ended = { error_max_turns: { reason: 'turns' } }
const refusal = (message, reason) => Object.assign(Error(`Claude plan: ${message}`), { stop: true, reason })
const integer = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0)

/** Token counts of one CLI run, in the API's names. Null when the run reported none. */
function usageOf(result) {
  const models = Object.values(result.modelUsage ?? {})
  const sum = (key) => models.reduce((total, model) => total + integer(model[key]), 0)
  if (models.length)
    return {
      input_tokens: sum('inputTokens'),
      output_tokens: sum('outputTokens'),
      cache_creation_input_tokens: sum('cacheCreationInputTokens'),
      cache_read_input_tokens: sum('cacheReadInputTokens'),
    }
  const { usage } = result
  if (!usage) return null
  return {
    input_tokens: integer(usage.input_tokens),
    output_tokens: integer(usage.output_tokens),
    cache_creation_input_tokens: integer(usage.cache_creation_input_tokens),
    cache_read_input_tokens: integer(usage.cache_read_input_tokens),
  }
}

/** What one CLI run produced: its answer and usage, or an error that says whether the plan
 * itself is spent or refused (then the next credential takes over) or only this conversation
 * failed. Its text is cut short: it is shown in the log and in the review. */
export function outcome(stdout, stderr = '') {
  let result
  try {
    const parsed = JSON.parse(stdout)
    result = Array.isArray(parsed) ? parsed.findLast((message) => message.type === 'result') : parsed
  } catch {}
  const usage = result ? usageOf(result) : null
  if (result && !result.is_error && result.subtype === 'success') {
    const value = result.structured_output
    if (value && typeof value === 'object') return { value, usage }
    throw Object.assign(Error('Claude plan: the reply did not match the schema'), { usage })
  }
  const said = String(result?.result || stderr || stdout).slice(0, 2000)
  const fail = (error) => {
    throw Object.assign(error, { usage })
  }
  if (/usage limit|session limit|weekly limit|limit reached|hit your .{0,20}limit|out of extra usage/i.test(said))
    fail(refusal('its usage limit is reached', 'limit'))
  if (/credit balance/i.test(said)) fail(refusal('no credit is left', 'credit'))
  if (/invalid api key|not logged in|\/login|oauth|token (has )?(expired|been revoked)|authenticat|\b401\b/i.test(said))
    fail(refusal('the token was refused', 'auth'))
  // The conversation ran and ended badly: the plan still works, so only this piece of work fails.
  if (result?.subtype?.startsWith('error_max_'))
    fail(Object.assign(Error(`Claude plan: ${result.subtype.slice(6).replaceAll('_', ' ')}`), ended[result.subtype]))
  const line = said.trim().split('\n')[0].slice(0, 160)
  return fail(refusal(line || 'the CLI gave no result', 'provider'))
}

function run(command, args, { input, env, cwd, timeout }) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'] })
    const out = []
    const err = []
    let size = 0
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout)
    child.stdout.on('data', (chunk) => {
      size += chunk.length
      if (size <= 64 * 1024 * 1024) out.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      if (err.length < 64) err.push(chunk)
    })
    child.on('error', (error) =>
      resolve({ stdout: '', stderr: error.code === 'ENOENT' ? 'the claude command is not installed' : error.message }),
    )
    child.on('close', (_code, signal) => {
      clearTimeout(timer)
      resolve({
        stdout: Buffer.concat(out).toString(),
        stderr: Buffer.concat(err).toString(),
        late: signal === 'SIGKILL',
      })
    })
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

/** Runs conversations on the plan. `merge` is the commit the lookups read, `gitDir` its
 * repository. Each run has an empty home and working folder, so no setting, memory file or
 * instruction file of this machine or of the pull request is loaded, and only the token of
 * all the job's secrets. The folder is removed when the run ends. */
export function planSession({ merge, gitDir, token, temp, command = 'claude', timeout = 12 * 60_000 }) {
  const server = join(import.meta.dirname, 'lookups.mjs')
  const systems = new Map()
  return async function session({ kind, system, content, schema, model, maxUSD }) {
    const home = mkdtempSync(join(temp, 'plan-'))
    if (!systems.has(kind)) {
      const file = join(temp, `plan-system-${kind}.txt`)
      writeFileSync(file, system)
      systems.set(kind, file)
    }
    const log = join(home, 'lookups.jsonl')
    const servers = {
      repository: {
        command: process.execPath,
        args: [server],
        env: { PATH: process.env.PATH, MERGE_SHA: merge, GIT_DIR: gitDir, LOOKUP_LOG: log },
      },
    }
    writeFileSync(join(home, 'mcp.json'), JSON.stringify({ mcpServers: servers }))
    const args = [
      '-p',
      ...['--output-format', 'json', '--model', model, '--effort', 'high'],
      ...['--system-prompt-file', systems.get(kind), '--json-schema', JSON.stringify(schema)],
      // No built-in tool at all: what the model reads comes through the two lookups only.
      ...['--tools', '', '--strict-mcp-config', '--mcp-config', join(home, 'mcp.json')],
      ...['--allowedTools', 'mcp__repository__read_file,mcp__repository__search'],
      ...['--permission-prompts', 'none', '--disable-slash-commands', '--no-chrome', '--no-session-persistence'],
      ...['--max-turns', '25', '--max-budget-usd', maxUSD.toFixed(2)],
    ]
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      CLAUDE_CODE_OAUTH_TOKEN: token,
      DISABLE_AUTOUPDATER: '1',
      DISABLE_TELEMETRY: '1',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    }
    try {
      const { stdout, stderr, late } = await run(command, args, { input: content, env, cwd: home, timeout })
      // One conversation that hangs says nothing about the plan: only this piece of work
      // fails. What it used is unknown, so the error carries no usage.
      if (late) throw Error('Claude plan: no answer in time')
      const lookups = existsSync(log)
        ? readFileSync(log, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line))
        : []
      return { ...outcome(stdout, stderr), lookups }
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }
}
