import { answer, object, text } from './claude.mjs'
import { git } from './git.mjs'

export const tools = [
  {
    name: 'read_file',
    description:
      'Read lines of a file, numbered. At most 400 lines a call. `version` is merged for the repository with the change, or base for the file as it was before the change.',
    input_schema: object({
      path: text,
      first: { type: 'integer' },
      last: { type: 'integer' },
      version: { type: 'string', enum: ['merged', 'base'] },
    }),
    strict: true,
  },
  {
    name: 'search',
    description:
      'Search the merged repository with an extended regular expression (git grep -E). `paths` is a git pathspec such as src/api or *.sql; use . for everything. Returns 80 lines, and says how many it left out.',
    input_schema: object({ pattern: text, paths: text }),
    strict: true,
  },
]
export const limits = { turns: 20, calls: 12, bytes: 1_600_000 }

/** How to find what a change breaks. Both the step that finds and the step that checks read it. */
export const impact = `Your tools read and search the whole repository at the merged state, not only the change.
Investigate the impact of a change, not only its lines:
1. Name what each change alters, adds or removes: a function's result, order, unit, default, null,
   error or side effect; a type, constant, column, constraint, contract field, configuration key,
   file, event or timing.
2. Search for everything that depends on it, in every language and folder: callers, readers of
   the stored value, other implementations and copies of the same rule, generated code, SQL,
   workflows, scripts, configuration, tests and documents. Search by the name and by the value.
3. Read those places and follow the effect on to their own callers and readers, through stored
   data and across services, until it can change nothing more. Do not stop at the first caller.
4. Ask at each place whether unchanged code still holds under the new behaviour. Code the change
   did not touch is where such a break is missed.
You have ${limits.turns - 1} rounds of at most ${limits.calls} lookups: ask for several at once, and stop when the answer is certain.`

/** Read-only lookups in the merge commit's objects, or in its first parent's: the base the
 * review compares with. Nothing is checked out or run. */
export function lookup(merge, { name, input }) {
  try {
    if (name === 'read_file') {
      const first = Math.max(1, input.first)
      const commit = input.version === 'base' ? `${merge}^1` : merge
      const lines = git('show', `${commit}:${input.path}`)
        .split('\n')
        .slice(first - 1, Math.min(input.last, first + 399))
      const shown = lines.map((line, i) => `${first + i}\t${line}`).join('\n')
      return shown.length > 40_000 ? `${shown.slice(0, 40_000)}\nCut here: read fewer lines.` : shown
    }
    const found = git('grep', '-nIE', '-e', input.pattern, merge, '--', input.paths)
    const lines = found.replaceAll(`${merge}:`, '').trimEnd().split('\n')
    const shown = lines.slice(0, 80).map((line) => line.slice(0, 300))
    if (lines.length > 80) shown.push(`${lines.length - 80} more lines not shown: narrow the pattern or the paths.`)
    return shown.join('\n')
  } catch (error) {
    // git grep exits 1, and says nothing, when no line matches.
    return error.status === 1 ? 'No match.' : 'Not found or not readable.'
  }
}

/** One question, with lookups until the model answers, on whichever credential the client
 * is using. A client that has one credential and no `converse` is asked turn by turn. */
export function converse({ client, ...conversation }) {
  return client.converse ? client.converse(conversation, dialogue) : dialogue(client.ask, conversation)
}

/** The conversation through the API. It only grows, so each turn reads the earlier ones from
 * the cache. */
export async function dialogue(ask, { look, content, progress = () => {}, ...request }) {
  const messages = [{ role: 'user', content }]
  let lookups = 0
  for (let turn = 1; turn <= limits.turns; turn++) {
    const reply = await ask({ ...request, tools, messages })
    if (reply.stop_reason !== 'tool_use') {
      progress(`answered after ${lookups} lookups`)
      return answer(reply)
    }
    const calls = reply.content.filter((block) => block.type === 'tool_use')
    const results = calls.map((call, i) => ({
      type: 'tool_result',
      tool_use_id: call.id,
      content: i < limits.calls ? look(call) : 'Not run: too many lookups at once.',
    }))
    lookups += Math.min(calls.length, limits.calls)
    messages.push({ role: 'assistant', content: reply.content }, { role: 'user', content: results })
    if (turn === limits.turns - 1 || Buffer.byteLength(JSON.stringify(messages)) > limits.bytes)
      results.push({ type: 'text', text: 'No lookups are left. Answer now.' })
  }
  throw Error('Ran out of lookups')
}
