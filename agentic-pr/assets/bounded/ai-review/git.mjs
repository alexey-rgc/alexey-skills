import { execFileSync } from 'node:child_process'

export const git = (...args) =>
  new TextDecoder('utf8', { fatal: true }).decode(
    execFileSync('git', args, { maxBuffer: 32 * 1024 * 1024, timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] }),
  )

/** Every changed path between two commits or trees, with its patch. */
export function changes(base, target) {
  const diff = ['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-textconv', '--no-renames']
  return git(...diff, '--name-only', '-z', base, target)
    .split('\0')
    .filter(Boolean)
    .map((path) => ({ path, patch: git(...diff, '--unified=6', base, target, '--', path) }))
}

/** The commits that brought a change of `path` onto the branch of `head` since it left `base`:
 * the merges and the direct commits on its own line of history, newest first. */
export function arrivals(base, head, path) {
  const from = git('merge-base', base, head).trim()
  return git('--literal-pathspecs', 'log', '--first-parent', '--format=%H', `${from}..${head}`, '--', path)
    .split('\n')
    .filter(Boolean)
}

/** The content hash of every file in a commit, by path. */
export function blobs(commit) {
  const rows = git('ls-tree', '-r', '-z', '--format=%(objectname) %(path)', commit).split('\0')
  return new Map(rows.filter(Boolean).map((row) => [row.slice(row.indexOf(' ') + 1), row.slice(0, row.indexOf(' '))]))
}

export function manifest(base, merge, head) {
  if (git('show', '-s', '--format=%P', merge).trim() !== `${base} ${head}`) throw Error('Stale merge parents')
  return changes(base, merge)
}

/** The files whose change against the base differs from the one `earlier` was reviewed with.
 * Null when that commit is gone or no longer merges: everything is then reviewed. */
export function changedSince(files, base, earlier) {
  try {
    const before = git('merge-tree', '--write-tree', base, earlier).trim()
    const reviewed = new Map(changes(base, before).map(({ path, patch }) => [path, patch]))
    // A reverted dependency vanishes from the PR diff. Recheck all remaining callers.
    const current = new Set(files.map(({ path }) => path))
    for (const path of reviewed.keys()) if (!current.has(path)) return null
    return files.filter(({ path, patch }) => reviewed.get(path) !== patch)
  } catch {
    return null
  }
}
