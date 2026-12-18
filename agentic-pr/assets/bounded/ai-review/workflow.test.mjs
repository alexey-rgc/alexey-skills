import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import config from './config.mjs'

const read = (name) => readFileSync(new URL(`../workflows/${name}.yml`, import.meta.url), 'utf8')
const workflow = read('ai-review')
const [, paid] = workflow.split('\n  ai-review:\n')
const job = (source, name) => source.split(`\n  ${name}:\n`)[1].split(/\n {2}(?=\S)/)[0]

test('sizing runs on every pull request, drafts included, without credentials or model calls', () => {
  const size = job(read('ai-review-size'), 'review-size')
  assert.match(read('ai-review-size'), /^on:\n {2}pull_request:\n\npermissions:\n {2}contents: read\n/m)
  // A change to the reviewer runs its tests there, where no secret is in reach.
  assert.match(size, /node --test \.github\/ai-review\/\*\.test\.mjs/)
  assert.match(size, /node .github\/ai-review\/size.mjs/)
  assert.doesNotMatch(size, /secrets\.|environment:|: write|if:/)
  assert.doesNotMatch(workflow, /size\.mjs/)
})

test('only a named person starts the paid review, for every event and only when the PR is ready', () => {
  const condition = paid.slice(paid.indexOf('    if: >-'), paid.indexOf('    runs-on:'))
  // A name and the default branch are required whatever follows, for both events. The list
  // holds GitHub logins; as shipped it holds a placeholder nobody can be.
  assert.match(
    condition,
    /^ {4}if: >-\n {6}contains\(fromJSON\('\["[\w-]+"(?:,"[\w-]+")*\]'\), github\.triggering_actor\) &&\n {6}github\.ref == format\('refs\/heads\/\{0}', github\.event\.repository\.default_branch\) && \(\n[\s\S]*\)\)\n$/,
  )
  assert.match(condition, /workflow_dispatch/)
  assert.match(condition, /!github.event.pull_request.draft/)
  assert.match(paid, /\.draft==false/)
  assert.match(paid, /actions: read/)
})

test('a pull request by any person is reviewed when its branch is in this repository', () => {
  const condition = paid.slice(paid.indexOf('    if: >-'), paid.indexOf('    runs-on:'))
  const step = paid.slice(
    paid.indexOf('- name: Read the pull request'),
    paid.indexOf('- name: Mark the PR head pending'),
  )
  assert.match(condition, /pull_request\.head\.repo\.full_name == github\.repository &&/)
  assert.match(condition, /pull_request\.user\.type == 'User'\)\)\n$/)
  assert.match(step, /\.head\.repo\.full_name==env\.GITHUB_REPOSITORY and/)
  assert.match(step, /\.user\.type=="User"\) \|/)
  // A rule on the author's association refused a member with write access through a team and
  // a private membership: GitHub's answer depends on who reads it.
  assert.doesNotMatch(workflow, /author_association/)
})

test('a manual fresh run bypasses restore and each paid attempt saves progress before publication', () => {
  assert.match(workflow, /fresh:[\s\S]*?type: boolean\s+default: false/)
  assert.match(paid, /if: .*?!inputs\.fresh/)
  const restore = paid.indexOf('node .github/ai-review/restore.mjs')
  const review = paid.indexOf('node .github/ai-review/run.mjs')
  const upload = paid.indexOf('actions/upload-artifact@')
  assert.ok(
    restore > 0 && restore < review && review < upload && upload < paid.indexOf('node .github/ai-review/comments.mjs'),
  )
  assert.match(paid.slice(review, upload), /always\(\)/)
  assert.match(paid, /actions\/upload-artifact@[a-f0-9]{40}/)
  assert.match(paid, /name: review-progress-\$\{\{ env.PR }}/)
  assert.match(paid, /path: \$\{\{ runner.temp }}\/progress.json/)
  assert.match(paid, /retention-days: 7/)
})

test('a pull request into any branch is reviewed against that branch, by the code of the default branch', () => {
  assert.doesNotMatch(workflow, /branches:/)
  assert.doesNotMatch(paid, /base\.ref\s*==/)
  assert.match(
    paid,
    /BASE_SHA=\$GITHUB_SHA\n +if \[\[ "\$BASE_REF" != "\$DEFAULT_BRANCH" \]\]; then\n +fetch "refs\/heads\/\$BASE_REF"/,
  )
  // A branch name reaches the shell and the environment file only as plain characters.
  assert.match(paid, /name='\^\[A-Za-z0-9\._\/-\]\+\$'/)
  assert.match(paid, /\(\.base\.ref \| test\(\$name\)\) and \(\.head\.ref \| test\(\$name\)\)/)
  assert.doesNotMatch(paid, /\$\{\{ *github\.(head_ref|base_ref|event\.pull_request\.(head|base)\.ref)/)
  const read = paid.indexOf('- name: Read the pull request')
  assert.ok(read > 0 && read < paid.indexOf('actions/checkout@'))
})

test('a run takes its limit from a label or an input and its model from the priced ones', () => {
  assert.match(paid, /select\(test\("\^review-budget:\[0-9\]\{1,4\}\$"\)\)/)
  assert.match(paid, /BUDGET: \$\{\{ inputs\.budget }}\n +MODEL: \$\{\{ inputs\.model }}/)
  const [, options] = workflow.match(/model:[\s\S]*?options: \[(.*)\]/)
  assert.deepEqual(options.split(', '), ['default', ...Object.keys(config.prices)])
  for (const model of Object.values(config.model)) assert.ok(config.prices[model], model)
  const { whole, verify } = config.hold
  assert.ok(whole > 0 && verify > 0 && whole + verify < 1)
  assert.ok(config.budget.ceilingUSD >= config.budget.capUSD)
})

test('merged parts are looked up with the repository token only, before the paid step', () => {
  const parts = paid.indexOf('node .github/ai-review/parts.mjs')
  const review = paid.indexOf('node .github/ai-review/run.mjs')
  assert.ok(parts > 0 && parts < review)
  assert.doesNotMatch(paid.slice(parts - 200, parts), /ANTHROPIC/)
})

test('the CLI of a Claude plan is installed at a pinned version, without the token, and may fail', () => {
  const [before, install] = paid.split('      - name: Install the Claude CLI when a plan token is set\n')
  const step = install.split('\n      - name:')[0]
  // Every earlier step, and this one, runs without any credential.
  assert.doesNotMatch(before, /secrets\./)
  assert.match(
    step,
    /PLAN: \$\{\{ secrets\.CLAUDE_CODE_OAUTH_TOKEN != '' \|\| secrets\.CLAUDE_CODE_OAUTH_TOKEN_2 != '' }}\n/,
  )
  assert.equal(step.match(/secrets\./g).length, 2)
  assert.match(
    step,
    /\[ "\$PLAN" = true \] \|\| exit 0\n +npm install --global @anthropic-ai\/claude-code@\d+\.\d+\.\d+\n/,
  )
  // Without the CLI the review still runs, on the other credentials.
  assert.match(step, /continue-on-error: true/)
  assert.ok(install.indexOf('node .github/ai-review/run.mjs') > step.length)
})

test('every configured credential reaches the review step, and no other step', () => {
  const [, review] = paid.split('      - name: Review\n')
  const step = review.split('\n      - name:')[0]
  const given = [...step.matchAll(/^ {10}(\w+): \$\{\{ secrets\.(\w+) }}$/gm)]
  // The name the controller reads is the name of the secret, for each one in the config.
  assert.deepEqual(
    given.map(([, name]) => name),
    config.credentials.map(({ secret }) => secret),
  )
  for (const [, name, secret] of given) assert.equal(name, secret)
  // Elsewhere a secret appears only as the question whether a plan token is set.
  const elsewhere = workflow.replace(step, '').match(/secrets\.\w+[^}]*/g)
  assert.deepEqual(elsewhere, ["secrets.CLAUDE_CODE_OAUTH_TOKEN != '' || secrets.CLAUDE_CODE_OAUTH_TOKEN_2 != '' "])
})

test('every action in the workflows of the reviewer is pinned by commit', () => {
  // Only the reviewer's own two files: a project's other workflows are its own to pin.
  const uses = ['ai-review', 'ai-review-size'].flatMap((name) =>
    [...read(name).matchAll(/^ *(?:- +)?uses: *(\S+)/gm)].map(([, action]) => `${name} ${action}`),
  )
  const external = uses.filter((use) => !use.includes(' ./'))
  assert.ok(external.length > 0)
  assert.deepEqual(
    external.filter((use) => !/@[0-9a-f]{40}$/.test(use)),
    [],
  )
})
