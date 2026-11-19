# MLOps for Claude Code and Codex

Use the six skills to review an existing ML project or set up a new one. They cover architecture, tech stack and releases, frontend, testing, functional coding, and model evaluation. The plugin includes project templates and tools for checking whether a model is ready to release.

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
