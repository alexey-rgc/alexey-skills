import assert from 'node:assert/strict'
import test from 'node:test'
import { record } from './format.mjs'
import { reviewedParts, settled } from './parts.mjs'

const repo = { full_name: 'example/project' }
const bot = { login: 'github-actions[bot]' }
const pull = (number, sha, extra = {}) => ({
  number,
  merged_at: '2026-12-01T00:00:00Z',
  merge_commit_sha: `merge-${sha}`,
  head: { sha, repo },
  base: { repo },
  ...extra,
})
const reviewed = (head, complete = true, blockers = [], user = bot) => ({
  user,
  body: `text\n\n${record({ head, complete, blockers })}`,
})

function api(pulls, reviews, files) {
  const asked = []
  const call = (path) => {
    asked.push(path)
    if (path.includes('/reviews')) return reviews[path.match(/pulls\/(\d+)/)[1]] ?? []
    if (path.includes('/files')) return files[path.match(/pulls\/(\d+)/)[1]] ?? []
    return pulls
  }
  return { call, asked }
}

test('only a merged part whose final commit had a complete review counts, without its blocked files', () => {
  const pulls = [
    pull(1, 'one'),
    pull(2, 'two'),
    pull(3, 'three'),
    pull(4, 'four', { merged_at: null }),
    pull(5, 'five', { head: { sha: 'five', repo: { full_name: 'fork/project' } } }),
    pull(6, 'six'),
  ]
  const reviews = {
    1: [reviewed('one', false), reviewed('one', true, [{ path: 'blocked.py' }])],
    // A push after the last complete review, an incomplete review, and a person's forged record.
    2: [reviewed('older')],
    3: [reviewed('three', false)],
    4: [reviewed('four')],
    5: [reviewed('five')],
    6: [reviewed('six', true, [], { login: 'someone' })],
  }
  const changed = [
    { filename: 'a.py', sha: 'a1', status: 'modified' },
    { filename: 'blocked.py', sha: 'b1', status: 'added' },
    { filename: 'gone.py', sha: 'g1', status: 'removed' },
    { filename: 'constructor', sha: 'c1', status: 'added' },
  ]
  const { call, asked } = api(pulls, reviews, { 1: changed, 2: changed, 3: changed, 6: changed })
  const found = reviewedParts(call, repo.full_name, 'phase/5 x')
  assert.deepEqual(found.parts, [1])
  assert.deepEqual(Object.entries(found.files), [
    ['a.py', ['a1']],
    ['constructor', ['c1']],
  ])
  // What each merge settled: the paths a complete review left with a blocker, or nothing at
  // all for a part whose last commit had no complete review. Unmerged and fork ones are absent.
  assert.deepEqual(found.merges, {
    'merge-one': { part: 1, blocked: ['blocked.py'] },
    'merge-two': { part: 2, blocked: null },
    'merge-three': { part: 3, blocked: null },
    'merge-six': { part: 6, blocked: null },
  })
  assert.equal(asked[0], 'repos/example/project/pulls?state=closed&base=phase%2F5%20x&per_page=100')
  assert.equal(asked.filter((path) => path.includes('/files')).length, 1)
})

test('a file reviewed in two parts keeps both contents, and fifty parts bound the search', () => {
  const pulls = Array.from({ length: 60 }, (_, i) => pull(i + 1, `head${i + 1}`))
  const reviews = Object.fromEntries(pulls.map((p) => [p.number, [reviewed(p.head.sha)]]))
  const files = Object.fromEntries(
    pulls.map((p) => [p.number, [{ filename: 'a.py', sha: `v${p.number}`, status: 'modified' }]]),
  )
  const { call } = api(pulls, reviews, files)
  const found = reviewedParts(call, repo.full_name, 'phase')
  assert.equal(found.parts.length, 50)
  assert.deepEqual(found.files['a.py'].slice(0, 2), ['v1', 'v2'])
})

test('a file is settled only when each commit that changed it is a reviewed part without a blocker on it', () => {
  const merges = {
    clean: { part: 1, blocked: [] },
    other: { part: 2, blocked: ['b.py'] },
    unreviewed: { part: 3, blocked: null },
  }
  assert.equal(settled(['clean', 'other'], merges, 'a.py'), true)
  assert.equal(settled(['clean', 'other'], merges, 'b.py'), false)
  assert.equal(settled(['clean', 'unreviewed'], merges, 'a.py'), false)
  // A commit no part accounts for is a direct push, or a part beyond the ones looked up.
  assert.equal(settled(['clean', 'direct'], merges, 'a.py'), false)
  assert.equal(settled([], merges, 'a.py'), false)
  assert.equal(settled(['clean'], undefined, 'a.py'), false)
})
