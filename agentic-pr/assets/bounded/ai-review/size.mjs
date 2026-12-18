// Size a full pull request using the same batches and whole-change payload as the reviewer.
import { appendFileSync } from 'node:fs'
import { capped } from './budget.mjs'
import { manifest } from './git.mjs'
import { plan, weight, wholeLimit } from './review.mjs'

export function size(files) {
  const { work, whole, documents, skipped, unsupported } = plan(files)
  const bytes = whole ? Buffer.byteLength(JSON.stringify(whole)) : 0
  const summary = [
    `Files ${files.length}`,
    `Review batches ${work.length}`,
    `Whole bytes ${bytes}`,
    `Documents ${documents.length}`,
    `Skipped ${skipped.length}`,
    `Unsupported ${new Set(unsupported.map((unit) => unit.path)).size}`,
  ].join(' · ')

  const gaps = []
  if (!files.length) gaps.push('nothing to review')
  if (unsupported.length) gaps.push('unsupported patches')
  if (bytes > wholeLimit) gaps.push(`whole change exceeds ${wholeLimit} bytes`)
  let warning = ''
  if (gaps.length) warning = `Review will be incomplete (${gaps.join(', ')}). Split the change or fix the gaps.`
  else if (capped(weight({ work, whole }).units))
    warning =
      'Larger than the usual AI review limit covers. Split the change, or raise the limit with a review-budget label.'
  else if (work.length >= 8 || bytes >= 1_000_000) warning = 'Large AI review. Consider splitting the change.'
  return { summary, warning }
}

if (import.meta.main) {
  const { BASE_SHA, MERGE_SHA, HEAD_SHA, GITHUB_STEP_SUMMARY } = process.env
  let files
  try {
    files = manifest(BASE_SHA, MERGE_SHA, HEAD_SHA)
  } catch {
    // A Git error can contain a patch path with embedded workflow commands.
    throw Error('Cannot read the full change. Check the merge parents and Git diff.')
  }
  const { summary, warning } = size(files)
  console.log(summary)
  if (warning) console.log(`::warning::${warning}`)
  if (GITHUB_STEP_SUMMARY) {
    const report = ['## AI review size', summary, warning].filter(Boolean).join('\n\n')
    appendFileSync(GITHUB_STEP_SUMMARY, `${report}\n`)
  }
}
