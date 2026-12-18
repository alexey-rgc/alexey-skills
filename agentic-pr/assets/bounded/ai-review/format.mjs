const inlineLimit = 10
const rank = { blocker: 0, major: 1, minor: 2 }
const escapeHtml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('@', '&#64;')
const count = (number, noun, plural = `${noun}s`) => `${number} ${number === 1 ? noun : plural}`

/** The findings worth a comment, the worst first, and the rest for the job summary. */
export function select(findings) {
  const kept = findings
    .filter((f) => ['confirmed', 'unverified'].includes(f.verdict))
    .toSorted((a, b) => rank[a.severity] - rank[b.severity])
  const worth = kept.filter((f) => f.severity !== 'minor')
  return { posted: worth.slice(0, inlineLimit), rest: [...worth.slice(inlineLimit), ...kept.slice(worth.length)] }
}

/** Only a verified blocker fails. Anything not reviewed or not verified is incomplete. */
export function conclude({ missing, whole, findings, files }) {
  const blockers = findings.filter((f) => f.verdict === 'confirmed' && f.severity === 'blocker').length
  const majors = findings.filter((f) => f.verdict === 'confirmed' && f.severity === 'major').length
  const unverified = findings.filter((f) => f.verdict === 'unverified').length
  const gaps = [
    missing.length && `${count(missing.length, 'file')} not reviewed`,
    !whole && 'whole-change check did not finish',
    unverified && `${count(unverified, 'finding')} not verified`,
    !files && 'nothing to review',
  ].filter(Boolean)
  const verdict = blockers ? 'fail' : gaps.length ? 'incomplete' : 'pass'
  const title = [verdict, count(blockers, 'blocker'), count(majors, 'major'), ...gaps].join(' · ')
  return { verdict, complete: !gaps.length, title }
}

export function detail(f) {
  const label = f.verdict === 'unverified' ? `${f.severity.toUpperCase()}, NOT VERIFIED` : f.severity.toUpperCase()
  return [
    `**${label}** · ${escapeHtml(f.rule)}`,
    escapeHtml(f.problem),
    `**When:** ${escapeHtml(f.scenario)}`,
    `**Fix:** ${escapeHtml(f.fix)}`,
  ].join('\n\n')
}

/** A credential the run left, how an unfinished run ended and what to do next. */
function ending(report) {
  const rows = []
  if (report.ran?.length) rows.push(`Ran on ${escapeHtml(report.ran.join(', then '))}.`)
  if (report.switched?.length && !report.exhausted)
    rows.push(`**Changed credential during the run:** ${escapeHtml(report.switched.join('; '))}.`)
  if (report.limited) rows.push(`**Stopped at the spending limit.** ${report.next}`)
  else if (report.stopped) rows.push(`**Stopped: ${escapeHtml(report.stopped)}.** ${report.next}`)
  else if (!report.complete) rows.push(report.next)
  if (report.exhausted)
    rows.push(
      'No credential is left. If the repository is connected to Codex, the comment `@codex review` asks it for a review meanwhile.',
    )
  return rows
}

/** Settled, and not by text that was already in the base: the pull request's own ruling or
 * open item did it, or the check did not say. */
const settledHere = (f) => f.verdict === 'settled' && f.settledBy?.source !== 'base'

/** What the pull request settled itself, for the owner to see and disagree with. */
function ownRulings(findings) {
  if (!findings.length) return []
  const items = findings.map(({ path, line, rule, problem, settledBy }) => {
    const { document, quote } = settledBy ?? {}
    const by = document ? `\`${escapeHtml(document)}\`` : 'a document the check did not name'
    return `- \`${escapeHtml(path)}:${line}\` · ${escapeHtml(rule)}: ${escapeHtml(problem)}\n  **Settled by** ${by}: "${escapeHtml(quote || 'no text quoted')}"`
  })
  return [
    "### Settled by this pull request's own text",
    'A ruling, divergence or open item settled these, and the check did not say that the base branch already has it. They do not count as blockers or majors. If you disagree with the text, the finding stands.',
    items.join('\n'),
  ]
}

export function summary(report, unanchored) {
  const own = report.findings.filter(settledHere)
  const dropped =
    report.findings.filter((f) => ['wrong', 'settled', 'duplicate'].includes(f.verdict)).length - own.length
  const rows = [
    `## AI review · ${report.title}`,
    `Commit \`${report.head}\`, ${report.scope}. ${count(report.findings.length, 'finding')} raised, ${dropped} dropped after a check against the repository${own.length ? `, ${own.length} settled by this pull request's own text` : ''}.`,
  ]
  if (report.reused) {
    const { batch, partial, whole, verify } = report.reused
    rows.push(
      `Reused ${count(batch, 'batch', 'batches')}, ${count(partial, 'partial batch', 'partial batches')}, ` +
        `${count(whole, 'whole-change pass', 'whole-change passes')} and ${count(verify, 'verification group')}.`,
      `Model \`${report.model}\`. Reported cost $${report.reportedUSD.toFixed(2)} of this run's ` +
        `estimated $${report.budgetUSD} limit (${report.budgetSource}).` +
        (report.planUSD ? ` $${report.planUSD.toFixed(2)} of it ran on a Claude plan and was not billed.` : ''),
    )
    if (report.covered.length)
      rows.push(
        `${count(report.covered.length, 'file')} had the detailed pass in ` +
          `${report.parts.map((n) => `#${n}`).join(', ')}: here only the whole-change pass read them.`,
      )
    rows.push(...ending(report))
  }
  if (report.missing.length) rows.push(`**Not reviewed:** ${escapeHtml(report.missing.slice(0, 30).join(', '))}`)
  if (report.errors.length) rows.push(`**Errors:** ${escapeHtml([...new Set(report.errors)].join(', '))}`)
  for (const f of unanchored) rows.push(`\`${escapeHtml(f.path)}:${f.line}\`\n\n${detail(f)}`)
  rows.push(...ownRulings(own))
  rows.push(`[Every finding and why it was kept or dropped](${report.url})`)
  return rows.join('\n\n')
}

/** What the next review of the pull request needs, hidden in the posted one. */
const marker = /<!-- ai-review (\S+) -->/g
export const record = (state) => `<!-- ai-review ${Buffer.from(JSON.stringify(state)).toString('base64')} -->`
/** The reviewer writes its record last: an earlier marker is text from the pull request. */
export function readRecord(body) {
  const found = [...(body ?? '').matchAll(marker)].at(-1)
  return found ? JSON.parse(Buffer.from(found[1], 'base64').toString()) : null
}
