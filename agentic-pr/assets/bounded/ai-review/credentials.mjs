// The credentials of a run: which of the configured secrets are set, the order the run uses
// them in, and how each one is asked.
import { anthropic, openrouter } from './claude.mjs'
import config from './config.mjs'
import { dialogue, openai } from './openai.mjs'
import { hoursToReset } from './plan.mjs'

const names = {
  anthropic: 'Anthropic API key',
  'claude-plan': 'Claude plan',
  openrouter: 'OpenRouter key',
  openai: 'OpenAI API key',
}

/** The configured credentials whose secret is set, in the order this run uses them, each with
 * its label. `failover` keeps the order of the list: the first is used until it fails. `rotate`
 * starts each run on the next one, and the others follow in the list's order as its backups.
 * In both, a Claude plan in the last hours before its weekly reset goes first: what is left of
 * its week would be lost. */
export function arrange(now, env, { credentials, rotation, plan } = config) {
  const count = {}
  const set = credentials
    .map((credential) => {
      const position = (count[credential.provider] ?? 0) + 1
      count[credential.provider] = position
      return { ...credential, label: `${names[credential.provider]}${position > 1 ? ` ${position}` : ''}` }
    })
    .filter(({ secret }) => env[secret])
  const start = rotation === 'rotate' && set.length ? (Number(env.GITHUB_RUN_NUMBER) || 0) % set.length : 0
  const turned = [...set.slice(start), ...set.slice(0, start)]
  const near = ({ provider, weeklyReset = plan.weeklyReset }) => {
    const hours = provider === 'claude-plan' ? hoursToReset(now, weeklyReset) : null
    return hours !== null && hours <= plan.firstHours
  }
  return [...turned.filter(near), ...turned.filter((credential) => !near(credential))]
}

/** How each credential is asked. `model` is the run's Claude model and `target` says whether
 * the pull request goes into the default branch (`main`) or another one (`part`). `session`
 * makes the runner of a Claude plan from its token. */
export function prepare(arranged, { env, model, target, session }) {
  const make = {
    anthropic: (key) => ({ send: anthropic(key) }),
    'claude-plan': (token) => ({ session: session(token) }),
    openrouter(key) {
      const routed = config.openrouter.models[model]
      if (!routed) throw Error(`No OpenRouter name is configured for ${model}`)
      // Only Anthropic's own servers: the review's request uses features others may lack.
      return { send: openrouter(key), model: routed, extra: { provider: { only: ['anthropic'] } } }
    },
    openai(key) {
      const chosen = config.openai.model[target]
      const price = config.openai.prices[chosen]
      if (!price) throw Error(`No price is configured for ${chosen}`)
      return { send: openai(key), dialogue, model: chosen, price }
    },
  }
  return arranged.map(({ provider, secret, label }) => {
    if (!make[provider]) throw Error(`Unknown provider in config.credentials: ${provider}`)
    return { label, ...make[provider](env[secret]) }
  })
}
