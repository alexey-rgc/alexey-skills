import config from './config.mjs'

const { baseUSD, perBatchUSD, capUSD, ceilingUSD } = config.budget

/** The amount a change of this many batches gets when nobody names another. */
export const sized = (batches) => Math.min(capUSD, baseUSD + perBatchUSD * batches)
/** Whether the cap gives such a change less than its size asks for. */
export const capped = (batches) => baseUSD + perBatchUSD * batches > capUSD

/** The spending limit of one run, for a change of `batches` units (`unit` names them). `input`
 * is a manual run's amount and `label` the one on the pull request's `review-budget:` label:
 * the input wins. An amount that is not a whole number of dollars from 1 up is ignored, and one
 * above the ceiling is lowered to it. */
export function limit(batches, { input = '', label = '', unit = 'batches' } = {}) {
  const [asked, source] = input ? [input, 'manual run'] : [label, 'review-budget label']
  const bySize = `${baseUSD} + ${perBatchUSD} × ${batches} ${unit}, at most ${capUSD}`
  if (!asked) return { usd: sized(batches), source: bySize }
  if (!/^[1-9]\d{0,3}$/.test(asked))
    return {
      usd: sized(batches),
      source: `${bySize}; the amount of the ${source} was not whole dollars and was ignored`,
    }
  const usd = Math.min(Number(asked), ceilingUSD)
  return { usd, source: usd < Number(asked) ? `${source}, lowered to the ceiling` : source }
}

/** How an unfinished review is continued: saved work is reused, so only the rest is paid for.
 * `raise` names a higher limit too, for a run the spending limit stopped. A review after a
 * push covered the changed files only (`partial`): a re-run of its job plans the same work and
 * reuses it, and a manual run would plan every file and reuse none of it. */
export function resume(pr, usd, raise, partial = false) {
  const dispatch = `gh workflow run ai-review.yml -f pr=${pr}`
  const more = Math.min(ceilingUSD, usd * 2)
  const reuse = 'The next run reuses the saved work and pays only for the rest'
  const manual = (command) => (partial ? '' : `, or run \`${command}\``)
  const whole = partial ? ' A manual run reviews every file again and reuses none of it.' : ''
  if (!raise) return `${reuse}: re-run this job${manual(dispatch)}.${whole}`
  if (more <= usd)
    return `${reuse}: re-run this job${manual(dispatch)}. The limit is already at its ceiling: split the change.${whole}`
  return (
    `${reuse}. For a higher limit, add the label \`review-budget:${more}\` and re-run this job` +
    `${manual(`${dispatch} -f budget=${more}`)}.${whole}`
  )
}
