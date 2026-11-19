// Check every workspace package with TypeScript and identify an empty language stage.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const workspaces = JSON.parse(execFileSync('pnpm', ['list', '-r', '--depth', '-1', '--json']))
let checked = 0
for (const { path } of workspaces) {
  if (path === process.cwd()) continue
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '.'], {
    cwd: path,
    encoding: 'utf8',
  })
  if (!(existsSync(join(path, 'tsconfig.json')) || /\.(tsx?|[cm]ts)$/m.test(files))) continue
  const { scripts } = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
  if (!scripts?.typecheck) throw new Error(`Missing typecheck script in ${path}`)
  execFileSync('pnpm', ['run', 'typecheck'], { cwd: path, stdio: 'inherit' })
  checked++
}
if (checked === 0) console.log('TypeScript type check is not applicable. No TypeScript workspace packages.')
