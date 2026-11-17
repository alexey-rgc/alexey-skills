# apps/cli

The command line, with one entry point.

Pick by how much the command line matters to the project:

- **A simple pipeline** that needs little from it: Typer with Rich, in Python. Keep it thin.
- **A command line that is a product of its own**, used heavily beside the web app: TypeScript,
  on the same packages as the web app.
