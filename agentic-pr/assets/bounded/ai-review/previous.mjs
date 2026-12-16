// Write the record of the last complete review of this pull request, if there is one.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { readRecord } from './format.mjs'

const env = process.env
try {
  const path = `repos/${env.GITHUB_REPOSITORY}/pulls/${env.PR}/reviews`
  const bodies = execFileSync(
    'gh',
    ['api', path, '--paginate', '--jq', '.[] | select(.user.login=="github-actions[bot]") | .body | @json'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  )
  const records = bodies
    .split('\n')
    .filter(Boolean)
    .map((line) => readRecord(JSON.parse(line)))
  const last = records.findLast((found) => found?.complete)
  if (last) writeFileSync(`${env.RUNNER_TEMP}/previous.json`, JSON.stringify(last))
  console.log(last ? `Last complete review: ${last.head}` : 'No complete review yet: reviewing everything.')
} catch (error) {
  console.log(`::warning::Earlier reviews could not be read (${error.name}): reviewing everything.`)
}
