import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { limit, resume } from './budget.mjs'
import { reviewer } from './claude.mjs'
import config from './config.mjs'
import { arrange, prepare } from './credentials.mjs'
import { lookup } from './explore.mjs'
import { conclude, select, summary } from './format.mjs'
import { arrivals, blobs, changedSince, git, manifest } from './git.mjs'
import { settled } from './parts.mjs'
import { planSession } from './plan.mjs'
import { openProgress } from './progress.mjs'
import { plan, review, weight } from './review.mjs'
import { verify } from './verify.mjs'

const env = process.env
const arranged = arrange(new Date(), env)
if (!arranged.length) throw Error(`No credential is set: ${config.credentials.map(({ secret }) => secret).join(', ')}`)
const rules = config.rules.map((path) => readFileSync(path, 'utf8')).join('\n')

const saved = (name) => {
  const path = `${env.RUNNER_TEMP}/${name}.json`
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
}
const files = manifest(env.BASE_SHA, env.MERGE_SHA, env.HEAD_SHA)
const previous = saved('previous')
const changed = previous && changedSince(files, env.BASE_SHA, previous.head)
const reviewed = changed ?? files
const scope = changed
  ? `${changed.length} of ${files.length} files, changed since ${previous.head.slice(0, 7)}`
  : `all ${files.length} files`
console.log(`Reviewing ${scope}`)

// A file whose merged content a part's complete review already read gets no batch of its own,
// if every change to it reached the branch through a part whose complete review left no
// blocker on it. A direct push, or a part merged unreviewed or with a blocker on the file,
// sends it back to the detailed pass.
const parts = saved('parts') ?? { parts: [], files: {}, merges: {} }
const merged = parts.parts.length ? blobs(env.MERGE_SHA) : new Map()
const elsewhere = new Set(
  reviewed
    .map((file) => file.path)
    .filter((path) => Object.hasOwn(parts.files, path) && parts.files[path].includes(merged.get(path)))
    .filter((path) => settled(arrivals(env.BASE_SHA, env.HEAD_SHA, path), parts.merges, path)),
)

// A pull request into the default branch and one into another branch can use different models.
const named = env.MODEL && env.MODEL !== 'default' ? env.MODEL : ''
const target = env.BASE_REF && env.BASE_REF !== env.DEFAULT_BRANCH ? 'part' : 'main'
const model = named || config.model[target]
const { units, unit } = weight(plan(reviewed, elsewhere))
const budget = limit(units, { input: env.BUDGET, label: env.BUDGET_LABEL, unit })
const gitDir = git('rev-parse', '--absolute-git-dir').trim()
const session = (token) => planSession({ merge: env.MERGE_SHA, gitDir, token, temp: env.RUNNER_TEMP })
const credentials = prepare(arranged, { env, model, target, session })
const order = credentials.map(({ label, model: own = model }) => `${label} (${own})`).join(', then ')
console.log(`Limit USD ${budget.usd} (${budget.source}), credentials: ${order}`)
const client = reviewer({ model, budgetUSD: budget.usd, credentials, log: console.log })
const started = Date.now()
const log = (line) => {
  const { calls, reportedUSD } = client.metrics()
  console.log(`${Math.round((Date.now() - started) / 1000)}s ${line} | ${calls} calls, USD ${reportedUSD.toFixed(2)}`)
}
// Saved work belongs to one version of the reviewer and one model. It does not depend on the
// base commit: a task is reused only when its own inputs and lookups still match.
const here = import.meta.dirname
const code = readdirSync(here)
  .filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'))
  .sort()
  .map((name) => readFileSync(join(here, name), 'utf8'))
const checkpoints = openProgress({
  directory: env.RUNNER_TEMP,
  repository: env.GITHUB_REPOSITORY,
  pr: env.PR,
  controller: [model, code],
  // The workflow creates a new merge commit on every attempt. Its tree is stable.
  tree: git('rev-parse', `${env.MERGE_SHA}^{tree}`).trim(),
  rules,
})
const context = { rules, look: (call) => lookup(env.MERGE_SHA, call), checkpoints, elsewhere }
const found = await review(reviewed, client, context, log)
// A blocker of the last review is checked again: it holds until the code answers it.
const carried = changed ? previous.blockers.map((f) => ({ ...f, carried: true })) : []
const checked = await verify([...carried, ...found.findings], client, context, log)
for (const f of checked.findings)
  console.log(`${f.verdict} ${f.severity} ${f.path}:${f.line} ${f.rule} | ${f.evidence ?? ''}`)

const result = { ...found, errors: [...found.errors, ...checked.errors], findings: checked.findings }
const { verdict, complete, title } = conclude({ ...result, files: files.length })
const usage = client.metrics()
const report = {
  title,
  verdict,
  complete,
  scope,
  url: env.RUN_URL,
  head: env.HEAD_SHA,
  base: env.BASE_SHA,
  reused: checkpoints.reused,
  model,
  budgetUSD: budget.usd,
  budgetSource: budget.source,
  parts: parts.parts,
  stopped: found.stopped || checked.stopped,
  next: complete ? '' : resume(env.PR, budget.usd, usage.limited, Boolean(changed)),
  ...usage,
  ...result,
  ...select(checked.findings),
}
const html = JSON.stringify(report.findings, null, 2)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary(report, report.rest)}\n\n<pre>${html}</pre>\n`)
writeFileSync(`${env.RUNNER_TEMP}/review.json`, JSON.stringify(report))
checkpoints.finish(complete)
