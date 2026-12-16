const inlineLimit = 10
const rank = { blocker: 0, major: 1, minor: 2 }
const escapeHtml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('@', '&#64;')
const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`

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

export function summary(report, unanchored) {
  const dropped = report.findings.filter((f) => ['wrong', 'settled', 'duplicate'].includes(f.verdict)).length
  const rows = [
    `## AI review · ${report.title}`,
    `Commit \`${report.head}\`, ${report.scope}. ${count(report.findings.length, 'finding')} raised, ${dropped} dropped after a check against the repository.`,
  ]
  if (report.missing.length) rows.push(`**Not reviewed:** ${escapeHtml(report.missing.slice(0, 30).join(', '))}`)
  if (report.errors.length) rows.push(`**Errors:** ${escapeHtml([...new Set(report.errors)].join(', '))}`)
  for (const f of unanchored) rows.push(`\`${f.path}:${f.line}\`\n\n${detail(f)}`)
  rows.push(`[Every finding and why it was kept or dropped](${report.url})`)
  return rows.join('\n\n')
}

/** What the next review of the pull request needs, hidden in the posted one. */
const marker = /<!-- ai-review (\S+) -->/
export const record = (state) => `<!-- ai-review ${Buffer.from(JSON.stringify(state)).toString('base64')} -->`
export function readRecord(body) {
  const found = body?.match(marker)
  return found ? JSON.parse(Buffer.from(found[1], 'base64').toString()) : null
}
