import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { detail, record, summary } from './format.mjs'
import { changes } from './git.mjs'

const env = process.env
const report = JSON.parse(readFileSync(`${env.RUNNER_TEMP}/review.json`, 'utf8'))
const patches = new Map(changes(env.BASE_SHA, env.MERGE_SHA).map(({ path, patch }) => [path, patch]))
const reviews = `repos/${env.GITHUB_REPOSITORY}/pulls/${env.PR}/reviews`
const gh = (args, input) => execFileSync('gh', ['api', ...args], { input, encoding: 'utf8' })

function added(patch, line) {
  let next = 0
  for (const row of patch.split('\n')) {
    const match = row.match(/^@@ -\d+(?:,\d+)? \+(\d+)/)
    if (match) next = Number(match[1])
    else if (next && /^[ +]/.test(row)) {
      if (next === line && row.startsWith('+')) return true
      next++
    }
  }
  return false
}
// A carried blocker already has its comment: it is named in the body, not posted again.
const anchored = (f) => !f.carried && patches.has(f.path) && added(patches.get(f.path), f.line)
const inline = report.posted.filter(anchored)
const blockers = report.findings
  .filter((f) => f.verdict === 'confirmed' && f.severity === 'blocker')
  .map(({ verdict, evidence, carried, ...finding }) => finding)
const state = record({ run: report.url, head: report.head, complete: report.complete, blockers })

function publish(comments, other) {
  const body = `${summary(report, other)}\n\n${state}`
  const input = JSON.stringify({ commit_id: report.head, event: 'COMMENT', body, comments })
  gh([reviews, '--silent', '--input', '-'], input)
}
// GitHub can store a review and still answer with an error. Look before posting again.
const stored = () => gh([reviews, '--paginate', '--jq', '.[].body']).includes(state)
try {
  publish(
    inline.map((f) => ({ path: f.path, line: f.line, side: 'RIGHT', body: detail(f) })),
    report.posted.filter((f) => !inline.includes(f)),
  )
} catch {
  if (!stored()) publish([], report.posted)
}
