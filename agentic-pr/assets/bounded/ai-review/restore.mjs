// Restore one untrusted progress document from a trusted AI review run.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const workflowPath = '.github/workflows/ai-review.yml'
const limit = 8 * 1024 * 1024
const options = { maxBuffer: limit, timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] }
const gh = (...args) => execFileSync('gh', ['api', ...args], options)
const positiveInteger = (n) => Number.isSafeInteger(n) && n > 0
// The workflow gives the default branch: a manual run counts only when started from it.
const defaultBranch = process.env.DEFAULT_BRANCH || 'main'

/** Whether `sha` is the checked-out commit of the default branch or an ancestor of it. A run
 * started by hand executes the workflow file of the ref it was started on, and a tag or branch
 * can borrow the default branch's name: only a commit of that branch proves the run was the
 * trusted reviewer's. Anything that cannot be decided, an unknown commit included, is not on it. */
export function onMain(sha, cwd = process.cwd()) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha)) return false
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD'], { ...options, cwd })
    return true
  } catch {
    return false
  }
}

function trusted(run, source, workflow, repo) {
  return (
    run.id === source.id &&
    run.repository?.full_name === repo &&
    run.head_repository?.full_name === repo &&
    run.repository.id === source.repository_id &&
    run.head_repository.id === source.head_repository_id &&
    run.workflow_id === workflow.id &&
    run.path === workflowPath &&
    run.head_branch === source.head_branch &&
    (run.event === 'pull_request_target' || (run.event === 'workflow_dispatch' && run.head_branch === defaultBranch))
  )
}

// The base branch is not part of the match: a pull request into a phase branch is reviewed
// too, and a task of a retargeted one is reused only if its own inputs still match.
function matchesPull(run, repo, pr, getPull) {
  const matches = (p) => p.number === Number(pr)
  if (run.pull_requests?.length) return run.pull_requests.some(matches)
  // A dispatch takes the PR as an input. Its artifact name selects the PR and
  // the reviewer checks it again inside the document.
  if (run.event === 'workflow_dispatch') return true
  // Target runs can report the feature branch with an empty pull_requests list.
  const pull = getPull()
  return (
    matches(pull) &&
    pull.base?.repo?.full_name === repo &&
    pull.head?.repo?.full_name === repo &&
    pull.head.ref === run.head_branch
  )
}

function newest(api, repo, pr, mainHas) {
  const root = `repos/${repo}/actions`
  const name = `review-progress-${pr}`
  const { artifacts } = JSON.parse(api(`${root}/artifacts?name=${name}&per_page=100`))
  const now = Date.now()
  const candidates = artifacts
    .filter(
      (a) =>
        a.name === name &&
        positiveInteger(a.id) &&
        a.expired === false &&
        Date.parse(a.expires_at) > now &&
        Date.parse(a.created_at) > now - 7 * 86_400_000 &&
        positiveInteger(a.workflow_run?.id) &&
        positiveInteger(a.workflow_run.repository_id) &&
        a.workflow_run.head_repository_id === a.workflow_run.repository_id &&
        typeof a.workflow_run.head_branch === 'string' &&
        a.workflow_run.head_branch.length > 0,
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
    .slice(0, 10)
  if (!candidates.length) return
  const workflow = JSON.parse(api(`${root}/workflows/ai-review.yml`))
  if (!positiveInteger(workflow.id) || workflow.path !== workflowPath) return
  let pull
  const getPull = () => {
    pull ??= JSON.parse(api(`repos/${repo}/pulls/${pr}`))
    return pull
  }
  // Incomplete reviews can fail. A rerun can also share its predecessor's run ID.
  for (const artifact of candidates) {
    const source = artifact.workflow_run
    const run = JSON.parse(api(`${root}/runs/${source.id}`))
    // The branch's name is not enough for a run started by hand: its commit decides.
    const fromMain = run.event !== 'workflow_dispatch' || mainHas(run.head_sha)
    if (trusted(run, source, workflow, repo) && fromMain && matchesPull(run, repo, pr, getPull)) return artifact
  }
}

function download(api, path) {
  try {
    return api(path)
  } catch (error) {
    // gh 2.107 can reject ZIP bytes even on a pipe. Older versions lack the flag.
    const refusal = 'the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway'
    if (!error.stderr?.includes(refusal)) throw error
    return api(path, '--allow-escape-sequences')
  }
}

function extract(bytes, temp, output) {
  const dir = mkdtempSync(join(temp, 'review-'))
  try {
    const zip = join(dir, 'archive.zip')
    writeFileSync(zip, bytes)
    const unzip = (...args) => execFileSync('unzip', args, { ...options, env: {} })
    if (unzip('-Z1', zip).toString() !== 'progress.json\n') throw Error('Unexpected archive members')
    const data = unzip('-p', zip, 'progress.json')
    JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(data))
    const file = join(dir, 'progress.json')
    writeFileSync(file, data)
    renameSync(file, output)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function restore(env, api = gh, mainHas = onMain) {
  const { GITHUB_REPOSITORY: repo, PR: pr, RUNNER_TEMP: temp } = env
  try {
    if (!isAbsolute(temp)) throw Error('Missing temporary directory')
    const output = join(temp, 'restore.json')
    rmSync(output, { force: true })
    if (!env.GH_TOKEN || !repo || !/^[1-9]\d*$/.test(pr)) throw Error('Missing review context')
    const artifact = newest(api, repo, pr, mainHas)
    if (!artifact) {
      console.log('No matching review progress. Starting fresh.')
      return
    }
    if (!positiveInteger(artifact.size_in_bytes) || artifact.size_in_bytes > limit) throw Error('Invalid size')
    extract(download(api, `repos/${repo}/actions/artifacts/${artifact.id}/zip`), temp, output)
  } catch {
    // gh failures can contain signed URLs, and unzip failures can contain artifact data.
    console.warn('::warning::No trusted review progress available. Starting fresh.')
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) restore(process.env)
