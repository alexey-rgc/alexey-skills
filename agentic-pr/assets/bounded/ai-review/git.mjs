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
    return files.filter(({ path, patch }) => reviewed.get(path) !== patch)
  } catch {
    return null
  }
}
