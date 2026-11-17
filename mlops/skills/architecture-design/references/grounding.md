# Grounding: understanding a system from what runs

Read this when the work touches a system that already exists.

The aim is an account of the system that is true today. Documentation describes what someone
intended or what was true once. A design built on a wrong picture of the present fails in ways
no review of the design will catch.

## Order of evidence

Trust sources in this order, and say which one each fact rests on:

1. What the running system does (logs, rows, files of a recent real run).
2. What you measured by running it yourself.
3. What the code says.
4. What a document says.

A fact that rests only on a document is a claim. Either check it higher up the list or mark it
as unchecked.

## How to read the system

1. **Start from what runs.** Find the entry points: package scripts, command-line commands, job
   and schedule definitions, deploy configuration. These show what the system does, whatever
   the README says.
2. **Follow one real run end to end.** Pick a real input. Run it, or read the logs of a recent
   run. Write down, in order, each module it passed through, each table and file it read or
   wrote, and each outside service it called. This one trace is worth more than reading every
   file. If the system spends money or calls outside services, follow one such run too: what
   was asked, under which configuration, and where the reply is kept.
   - Before running the system or its tests, check what they connect to and write to (a
     database, a local service stack, shared folders, paid services). A copy of a repository
     can still point at the real thing.
   - When no real run can be followed, the test suite is what runs. Run it, and say that the
     account rests on tests and code.
3. **Read the data as it is.** The schema from the applied migrations or from the database
   itself, row counts, the files actually present in storage. Not the schema document.
4. **List what a result depends on besides its inputs**: settings, prompt and configuration
   versions, and files and environment on the machine it runs on. Whatever is recorded on one
   machine only, or changes without a version, means the result cannot be rebuilt elsewhere
   or later.
5. **Get the dependencies from a tool.** An import graph or a search, not a diagram someone
   drew.
6. **Then read the documents, and list where they disagree with the code.** The list of
   disagreements is one of the outputs. Do not fix the documents silently and do not believe
   them silently.

## Checking that you understood

- **Predict, then run.** Before running a scenario, write what you expect to happen. A wrong
  prediction marks the exact place where your picture is off.
- **Say when each thing would break.** For every item the planned change touches, state whether
  a mistake would show at build time, at run time, or silently. An item with no
  answer is not understood yet.
- **Treat the brief as a hypothesis**. Map what the change would affect on every
  surface (code, schema, configuration, jobs, deployments, consumers), including the surfaces
  you expect to be untouched.
- **Do not ask the owner what the repository or a probe can answer**. Ask them to
  confirm the summary.

## What to hand over

A short "system as built" note, in its own file beside the design doc, or in chat when the
work is small:

- One page at most on what the system does and how its parts connect, one fact per line or
  table row.
- Each fact with a reference a reader can follow (`path:line`, a command and its output, a
  table name), and a mark: **ran it**, **read it in code**, or **document only**.
- Where documents and code disagree.
- What you could not see or check.

For architecture work, the owner confirms or corrects the note before the design goes further. It
reaches them in the same message as the ranked scenarios and the risk list. For a change inside
an existing structure, state the summary and proceed. For a large migration it is worth having
a second agent derive the same note in a fresh context and comparing the two. For anything
smaller that costs more than it finds.
