# Files and the models file

Read this when creating a file, deciding where a piece of code or a type goes, or looking at a
file that has grown.

## One file, one job

- **Every file opens with a short description of what it does.** One line, at the very top.
  It is what a reader, and an agent, check the rest of the file against.
- **If that line needs an "and", the file has two jobs.** Every top-level name in the file
  serves the one line.
- **Related functions stay in one file.** The test is whether they belong together, not how
  many there are. A file that holds one whole job is right at any length.
- **Do not add a file that only passes calls through**, and do not cut a job into files that
  must be read together. Many shallow files cost more to follow than one that holds together.

## When a file has grown

There is no limit on length. Length is a reason to read the top line again.

- **A file is bloated when it has become a run of unrelated functions** that combine
  different functionality. It is then split by job, each new file with its own line at the
  top.
- **Signs of a second job**: the top line no longer covers what is in the file; one group of
  functions shares nothing with another group; a change to one group never touches the other;
  the file needs imports that only one group uses.
- **Signs that a split went too far**: two files always change together; one cannot be
  understood without opening the other; a file holds a single short function that one caller
  uses.
- **A file should still be readable whole.** Agents read a file through tools that return a
  bounded amount per call and edit by matching exact text, so a file read in pieces is edited
  with part of the picture. That is one more reason to split a file that has two jobs. It is
  not a reason to split one that has one.

## The models file

Records and classes that are shared live apart from the functions that use them, in one models
file per package.

- **One models file per package, or per significant module of one.** The unit is whatever has
  its own vocabulary: a package, or a large module inside it. There is not one for the whole
  repository.
- **It holds what more than one file uses**: the records, classes, enums and unions that
  several files of the package share, and the ones the package hands to its callers.
- **A type that one file uses stays in that file**, beside its user. It moves to the models
  file the day a second file needs it. A private type kept far from its only user is harder
  to change, and the models file stops being the shared vocabulary.
- **The models file imports nothing from the project.** The standard library, and other
  models or contracts, are all it needs. A file that imports nothing from its own package
  cannot be part of an import cycle, and it can be read on its own.
- **It holds definitions, not work.** No input or output, no database session, no framework
  object, no configuration loading and no workflow. A record there may carry what depends
  only on its own fields.
- **When it grows, it becomes a models package split by area of the domain**, with explicit
  imports. Never a split by kind (`enums`, `dataclasses`, `types`): that spreads one concept
  across several files.
- **A record that crosses between parts is a contract.** It lives in the contracts package,
  not in either part's models file (`architecture-design`).

## Imports and entry points

- **Import from the file that defines a thing.** No file that only re-exports others: it
  hides where a name lives and defeats the import rules.
- **An entry point is thin.** It reads its arguments and calls. Logic placed in an entry point
  cannot be imported or tested without running the program.
- **What varies is data.** A value that differs per source, customer or deployment is
  configuration that generic code reads. A named instance in the code is a defect to
  restructure, not a place for a comment (`architecture-design`).

## The reach of a change

- **A change stays inside its task.** One purpose per change. No formatting sweep and no fix
  noticed in passing: a second concern is a second change. A mixed change cannot be reviewed
  or undone by purpose.
- **Tell the owner what was noticed and left alone.** The thing still gets fixed, in a change
  of its own.
