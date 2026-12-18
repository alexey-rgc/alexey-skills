// Write what the pull requests merged into this one's branch, the parts of a phase, say about
// its files: which content a complete review read, and what each merge settled. The reviewer
// skips the detailed pass of a file only when both agree (run.mjs).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { readRecord } from './format.mjs'

const limit = 50

/** The complete review of a merged pull request's final commit, if it had one. A commit
 * pushed after the last complete review was never reviewed: such a part counts for nothing. */
function lastReview(api, repo, pull) {
  const last = api(`repos/${repo}/pulls/${pull.number}/reviews?per_page=100`)
    .filter((review) => review.user?.login === 'github-actions[bot]')
    .map((review) => readRecord(review.body))
    .findLast((found) => found?.complete)
  return last?.head === pull.head.sha ? last : null
}

/** A file a part left in place and its review left without a blocker. */
const kept =
  (blocked) =>
  ({ filename, sha, status }) =>
    status !== 'removed' && sha && !blocked.has(filename)

/** `files`: path to content hashes, from the merged pull requests whose final commit had a
 * complete review, without the files that review left with a blocker. `merges`: the commit
 * each merged pull request became on the branch, with the paths its complete review left
 * with a blocker, or null when its final commit had no complete review. */
export function reviewedParts(api, repo, branch) {
  const pulls = api(`repos/${repo}/pulls?state=closed&base=${encodeURIComponent(branch)}&per_page=100`)
    .filter((pull) => pull.merged_at && pull.head?.repo?.full_name === repo && pull.base?.repo?.full_name === repo)
    .slice(0, limit)
  const files = new Map()
  const parts = []
  const merges = {}
  for (const pull of pulls) {
    const last = lastReview(api, repo, pull)
    const blocked = new Set((last?.blockers ?? []).map((finding) => finding.path))
    if (pull.merge_commit_sha)
      merges[pull.merge_commit_sha] = { part: pull.number, blocked: last ? [...blocked] : null }
    if (!last) continue
    for (const { filename, sha } of api(`repos/${repo}/pulls/${pull.number}/files?per_page=100`).filter(kept(blocked)))
      files.set(filename, [...(files.get(filename) ?? []), sha])
    parts.push(pull.number)
  }
  return { parts, files: Object.fromEntries(files), merges }
}

/** Whether every commit that brought a file's changes onto the branch is the merge of a part
 * whose complete review left no blocker on that file. No such commit settles nothing. */
export const settled = (commits, merges, path) =>
  commits.length > 0 && commits.every((sha) => merges?.[sha]?.blocked?.includes(path) === false)

if (import.meta.main) {
  const env = process.env
  const gh = (path) =>
    execFileSync('gh', ['api', path, '--paginate', '--slurp'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  try {
    const found = reviewedParts((path) => JSON.parse(gh(path)).flat(), env.GITHUB_REPOSITORY, env.HEAD_REF)
    writeFileSync(`${env.RUNNER_TEMP}/parts.json`, JSON.stringify(found))
    console.log(
      found.parts.length
        ? `Reviewed parts merged into this branch: ${found.parts.map((n) => `#${n}`).join(', ')}`
        : 'No reviewed part was merged into this branch.',
    )
  } catch (error) {
    console.log(`::warning::Reviewed parts could not be read (${error.name}): every file gets its detailed pass.`)
  }
}
