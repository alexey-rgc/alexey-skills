# MLOps for Claude Code and Codex

Use the seven skills to review an existing ML project or set up a new one. They cover architecture, tech stack and releases, frontend, testing, functional coding, and model evaluation. The plugin includes project templates and tools for checking whether a model is ready to release.

## Install from the ZIP

Extract the archive somewhere permanent. Open a terminal in the extracted folder containing `.claude-plugin/marketplace.json` and the `mlops/` directory. Run the two commands for your agent.

**Claude Code**

```sh
claude plugin marketplace add .
claude plugin install mlops@alexey-skills
```

**Codex**

```sh
codex plugin marketplace add .
codex plugin add mlops@alexey-skills
```

## Try it

Start a fresh session in your project and ask: “Use the MLOps plugin to review how we split our data, evaluate candidate models, and decide what goes live. Point me to the code behind each finding.”

## Review a project

In Claude Code use `/mlops:review full` or `/mlops:review pr`. In Codex ask
“Use the mlops review skill in full mode” or “Use the mlops review skill in pr mode”.

- **full** assigns modules and their connections to subagents. The lead reviewer
  checks coverage and verifies complete flows across modules, including local edits.
- **pr** reviews the current branch's commits since the last merged PR on that
  branch or its fork point. It follows changes through unchanged callers, data
  producers and consumers. You can specify a base branch or commit if needed.

Both modes report findings, evidence and gaps without applying fixes.
