---
name: functional-coding
description: >-
  How to write and change code inside an existing structure. Use whenever a part of a system
  is implemented or adjusted: writing or changing a function, a
  class, a data record or a module, a training loop or model code, adding a field to a record, creating a file, deciding where
  a piece of code or a type goes, fixing a bug, refactoring, and writing comments or
  docstrings. Also use before handing a change over, to take out what was not asked for. Not
  for deciding the parts of a system or a contract between them (that is architecture-design),
  not for writing tests (testing-principles) and not for choosing a library or a lint rule
  (tech-stack).
---

# Functional coding

This is a way of writing and changing code inside a structure that already exists. It is
guidance with reasons, not a rulebook. Use judgement. When the situation calls for
something else, do that and say why in one line.

**The owner**, throughout this skill, is the person who actively maintains and works on the
project. They read every change, so code is written to be read by them.

Where a project already has its own conventions (where types live, how files are named, how
errors are raised), follow them. What follows is for code that has none, and for judging
whether a change leaves the code easier or harder to read.

If the work adds a part that is deployed on its own, a data store, an outside dependency or a
contract between parts, it is architecture work. Use `architecture-design` first.

## What matters most

**1. The change is the task, and nothing else.** One purpose per change. No extra file, option,
layer or setting "for later", no fix noticed in passing, and no formatting sweep: a second
concern is a second change. Before writing a helper, look for one that exists. An agent writes
code faster than the owner can read it, so everything the task did not need is a cost with no
return.

**2. A function is used through its signature.** It does one thing completely, every parameter
and the return value carry a type, and a caller can use it without reading its body. Split a
function only when the piece stands alone. Two functions that must be read together are one
function cut in the wrong place. Length is a prompt to read again, not a target. See
[references/functions.md](references/functions.md).

**3. Records first, at the edge of the part.** Define the records a part takes in and gives out
before writing the functions that use them. Untrusted input is parsed into a precise record
once, where it enters, and the code inside trusts the type. A record used only inside the part
may emerge with the code, and "defined first" does not mean frozen. See
[references/data-types.md](references/data-types.md).

**4. A record for data, a function for behaviour.** A record has named, typed fields and does
not change after it is made. A class is for the case where state and the behaviour that guards
it must travel together. A loose dictionary is not a record.

**5. Extend by adding, where a record is stored or shared.** A new field is optional with a
default, a field's type and meaning never change, and a removed name is never reused. A record
that lives inside one part is simply changed, and the type checker finds its users. Nothing is
added for a need that is only guessed.

**6. One file, one job, said in one line at the top.** Every file opens with a short
description of what it does. If that line needs an "and", the file has two jobs. There is no
limit on length. A file is bloated when it has become a run of unrelated functions that combine
different functionality, and then it is split by job. Do not split what must be read together.
See [references/files-and-models.md](references/files-and-models.md).

**7. Shared records and classes live in the package's models file.** One per package, or per
significant module. It holds what more than one file uses, and it imports nothing from the
project. A type that one file uses stays beside its user until a second file needs it.

**8. A comment says what the code cannot.** Why it is done this way, or what a caller must
know: units, side effects, errors raised. Never a restatement of the code, and never a note
about the change just made. A docstring only where it adds something. See
[references/comments-and-noise.md](references/comments-and-noise.md).

Two kinds of code run under adjusted rules. Model and training code has standing exceptions
to points 2 and 4, listed in [references/ml-code.md](references/ml-code.md): they hold in the
system as well as in experiments, and need no line of explanation each time. Code under
`experiments/` takes this whole skill as advice, not as a limit, until it is promoted
(`architecture-design`, the experiments reference).

Three things from the other skills hold in every function. It fails loudly, with no fallback
path and no silent default (`architecture-design`, points 6 and 8). Its logic sits apart from
input and output, so it can be tested small (`testing-principles`, point 2). What varies per
source, customer or deployment is configuration that generic code reads, not a branch in the
code (`architecture-design`).

## Where agents go wrong here

- **Code nobody asked for**: an option, a layer, a configuration setting or a whole file added
  in case it is needed (point 1).
- **A new helper beside an old one that does the same.** Search first.
- **Checks inside trusted code**: handling for a case that cannot happen, a handler that
  swallows the error, a default that hides a missing value.
- **A class around one function**, or a dictionary passed where a record belongs (point 4).
- **Fields and hooks added "to be extendable"** on a record that never leaves its part
  (point 5).
- **Comments that restate or narrate**, banners and dividers, a docstring that repeats the
  signature (point 8).
- **Reading "fewer comments" as "none"**, and dropping the units, the side effects and the
  errors a caller needs.
- **Splitting to meet a number**: many small files and pass-through functions that have to be
  read together.
- **A models file that became a dumping ground**, or one that imports the project.
- **Old code kept beside the new**: commented out, behind a shim, or under an alias.
- **Raising a lint limit to get a green build.** A limit that is hit is met, or taken to the
  owner.

## Reference files

Read only what the task in front of you needs.

| File | Read it when |
| --- | --- |
| [references/functions.md](references/functions.md) | Writing or changing a function: its size, parameters, return value, where input and output go, how it fails. |
| [references/data-types.md](references/data-types.md) | Defining or changing a record, a class, an enum or a union, or adding a field to one. |
| [references/files-and-models.md](references/files-and-models.md) | Creating a file, deciding where code or a type goes, or looking at a file that has grown. |
| [references/comments-and-noise.md](references/comments-and-noise.md) | Writing a comment or a docstring, and before handing a change over. |
| [references/ml-code.md](references/ml-code.md) | Writing a training loop, a model, a data loader, an evaluation, or any code built on tensors, arrays or data frames. |

## Companion skills

- `architecture-design`: the parts of a system and the contracts between them. This skill
  works inside that structure.
- `testing-principles`: the test that proves the change, and the boundary checks.
- `tech-stack`: the libraries, and the lint rules that hold the limits named here. This skill
  names a tool only as an example.
- `frontend`: the screens of a web app, and React practice.
