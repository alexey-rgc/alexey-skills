# Comments and noise

Read this when writing a comment or a docstring, and before handing a change over.

## Comments

- **A comment exists only where it tells the reader what the code cannot**: why it is done
  this way, or what a caller must know.
- **Never restate the code.** A comment that says what the next line does doubles what has to
  be kept true and adds nothing.
- **Never narrate the change.** No "added", "now uses", "fixed" or "previously". A comment
  describes the code as it stands. The history belongs in the commit message.
- **Fewer comments does not mean none.** The ones a caller needs stay: a unit, a side effect,
  an error that can be raised, something that must be true before the call. Dropping those is
  the opposite mistake.
- **A comment that explains a poor name is replaced by a better name.** The name is read at
  every call, the comment only where the thing is defined.
- **A comment is checked when the code beside it changes.** A wrong comment is worse than
  none, so it is fixed or deleted in the same change. Generated comments are wrong often
  enough that each one is read against the code before it is kept.
- **No decoration**: no banners, dividers, emoji or headings such as "helper functions".

## Docstrings

- **A docstring only where it adds something.** A function used from outside its file gets
  one when there is something to say that the signature does not show. A private, short or
  obvious function gets none.
- **It says what a caller needs**: units, side effects, errors raised, what must hold before
  the call, what comes back when there is nothing to return.
- **It does not repeat the signature.** Parameter names and types are already there. A line
  per parameter that restates its name is filler.
- **It does not describe how the function works inside.** That is the body's job, and it
  changes without the caller needing to know.

## The line at the top of a file

- **Every file opens with a short description of what it does.** One line. In Python it is
  the module's docstring, elsewhere a comment on the first line.
- **It says the file's job, not its contents.** "Parses an upload into records" and not
  "contains the parsing functions and helpers".
- **It is kept true.** When a change makes the line wrong, either the line changes or the new
  code belongs in another file (see [files-and-models.md](files-and-models.md)).

## Noise

- **No commented-out code.** Delete it. Version control keeps it, and nobody can tell whether
  it still works or why it stayed.
- **Replace, do not keep beside.** When something is replaced, the old path goes in the same
  change. No shim, alias or re-export for a caller that does not exist, unless the owner
  asked for one.
- **Nothing that was not asked for**: no extra file, option, layer or setting "for later".
  Each addition is tied to something the task requires.
- **No check for a case that cannot happen**, no handler that swallows an error, no default
  that hides a missing value (see [functions.md](functions.md)).
- **A note about missing work says what is missing and why that is acceptable now**, or it is
  not written. A bare "TODO" is a comment nobody owns.

## Before handing over

Read the change once more, as the owner will:

- Does every part of it serve the task? What does not is taken out.
- Did a helper, a record or a constant already exist for something that was written new?
- Did anything old stay beside the new?
- Would each comment still be true and useful to a reader who never saw this change?
- Does the first line of each touched file still describe it?
- Was any limit raised or any check loosened to get a pass? That goes to the owner.
