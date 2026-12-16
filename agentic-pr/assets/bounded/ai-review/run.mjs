import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { reviewer } from './claude.mjs'
import { lookup } from './explore.mjs'
import { conclude, select, summary } from './format.mjs'
import { changedSince, manifest } from './git.mjs'
import { review } from './review.mjs'
import { verify } from './verify.mjs'

const env = process.env
// Trusted files of the default branch. Every call reads them: keep them short.
const sources = ['.github/ai-review/instructions.md']
if (!env.ANTHROPIC_API_KEY) throw Error('Missing ANTHROPIC_API_KEY')
const rules = sources.map((path) => readFileSync(path, 'utf8')).join('\n')

const files = manifest(env.BASE_SHA, env.MERGE_SHA, env.HEAD_SHA)
const recorded = `${env.RUNNER_TEMP}/previous.json`
const previous = existsSync(recorded) ? JSON.parse(readFileSync(recorded, 'utf8')) : null
const changed = previous && changedSince(files, env.BASE_SHA, previous.head)
const reviewed = changed ?? files
const scope = changed
  ? `${changed.length} of ${files.length} files, changed since ${previous.head.slice(0, 7)}`
  : `all ${files.length} files`
console.log(`Reviewing ${scope}`)

const client = reviewer()
const started = Date.now()
const log = (line) => {
  const { calls, reportedUSD } = client.metrics()
  console.log(`${Math.round((Date.now() - started) / 1000)}s ${line} | ${calls} calls, USD ${reportedUSD.toFixed(2)}`)
}
const context = { rules, look: (call) => lookup(env.MERGE_SHA, call) }
const found = await review(reviewed, client, context, log)
// A blocker of the last review is checked again: it holds until the code answers it.
const carried = changed ? previous.blockers.map((f) => ({ ...f, carried: true })) : []
const checked = await verify([...carried, ...found.findings], client, context, log)
for (const f of checked.findings)
  console.log(`${f.verdict} ${f.severity} ${f.path}:${f.line} ${f.rule} | ${f.evidence ?? ''}`)

const result = { ...found, errors: [...found.errors, ...checked.errors], findings: checked.findings }
const { verdict, complete, title } = conclude({ ...result, files: files.length })
const report = {
  title,
  verdict,
  complete,
  scope,
  url: env.RUN_URL,
  head: env.HEAD_SHA,
  base: env.BASE_SHA,
  ...client.metrics(),
  ...result,
  ...select(checked.findings),
}
const html = JSON.stringify(report.findings, null, 2)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary(report, report.rest)}\n\n<pre>${html}</pre>\n`)
writeFileSync(`${env.RUNNER_TEMP}/review.json`, JSON.stringify(report))
