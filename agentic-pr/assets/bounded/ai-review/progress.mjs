import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

// restore.mjs checks the producing workflow. This checksum catches damaged files,
// not their origin. `controller` pins the trusted reviewer code, model, tools and prompts.
// The base commit is left out on purpose: when the base branch moves, a task is reused
// only if its own inputs and lookups still match.
function read(path, scope) {
  if (!existsSync(path)) return new Map()
  try {
    const { data, checksum } = JSON.parse(readFileSync(path, 'utf8'))
    if (scope === data.scope && checksum === digest(data)) return new Map(data.entries)
  } catch {
    console.warn('::warning::Review progress was unreadable. Reviewing from scratch.')
  }
  return new Map()
}

/** One task per batch, whole-change pass or verification group. Keep answers and
 * lookup arguments and hashes, never the prompt, source text or tool replies. */
export function openProgress({ directory, repository, pr, controller, rules, tree }) {
  const scope = digest([2, repository, pr, controller, rules])
  const entries = read(join(directory, 'restore.json'), scope)
  const active = new Set()
  const reused = { batch: 0, partial: 0, whole: 0, verify: 0 }
  const path = join(directory, 'progress.json')

  function write() {
    const data = { scope, entries: [...entries] }
    writeFileSync(`${path}.tmp`, JSON.stringify({ data, checksum: digest(data) }))
    renameSync(`${path}.tmp`, path)
  }

  function task(kind, input, look) {
    const key = digest([kind, input])
    active.add(key)
    const prior = entries.get(key)
    // Reads include their line ranges. Replaying searches also rechecks negative
    // results, so a newly added caller invalidates the original batch.
    const usable =
      prior &&
      (prior.tree === tree || (kind === 'batch' && prior.reads.every(({ call, hash }) => digest(look(call)) === hash)))
    const reads = usable ? prior.reads : []
    if (usable) {
      reused[kind === 'batch' && prior.value.remaining.length ? 'partial' : kind]++
    }
    return {
      value: usable ? prior.value : undefined,
      look(call) {
        const result = look(call)
        if (kind === 'batch') reads.push({ call: { name: call.name, input: call.input }, hash: digest(result) })
        return result
      },
      save(value) {
        entries.set(key, { tree, reads, value })
        write()
      },
    }
  }

  function finish(complete) {
    // An empty record supersedes old progress after a complete review.
    for (const key of entries.keys()) if (complete || !active.has(key)) entries.delete(key)
    write()
  }
  return { task, finish, reused }
}
