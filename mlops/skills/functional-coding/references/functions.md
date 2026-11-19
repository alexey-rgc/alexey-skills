# Functions

Read this when writing or changing a function.

## What a function is for

- **A caller uses it from its signature and its docstring, without reading its body.** This
  is the test for everything below. A function that has to be read to be used has leaked what
  it was meant to hide.
- **It does one thing completely.** "Completely" matters as much as "one": the caller is not
  left to finish the job by calling three more functions in the right order.
- **Its name says what it returns or does, in the project's own words.** One word keeps one
  meaning across the part. The name is most of what a caller reads, and no tool checks it.

## Size and splitting

- **Split only when the piece stands alone.** It has a name that says what it does, and it can
  be understood and tested without the rest. Every split adds an interface, and a piece whose
  interface is as large as its body hides nothing.
- **Merge two functions that must be read together.** If neither can be understood without
  the other, they are one function cut in the wrong place.
- **Length is a prompt to read again, not a target.** Past about forty lines, or three levels
  of nesting, look at the function once more. Do not split to meet a number. No study supports
  a line limit. Nesting and branching are what make a function hard to follow.
- **Return early for the cases that end the function**, and keep the main path unindented.
- **Search before adding a helper, and write none for a single use.** A second helper that
  does what an existing one does is the commonest duplication in generated code.

## Parameters and what comes back

- **Every parameter and the return value carry a type.** `Any`, `any` and a cast are holes in
  the contract, and each has its reason written beside it.
- **Few parameters.** Past about five, the function is probably doing two things. A record
  passed in their place must exist for its own reason, not as a bag made to get under a limit.
- **No positional boolean.** `process(data, True)` cannot be read at the call. An option is
  passed by name. A flag that selects different behaviour becomes two named functions. A flag
  that is data, carried through from input, is fine.
- **A function returns a value or changes state, not both.** It does not change its
  arguments, and it has no mutable default.
- **No default that hides a missing input.** What a function needs is a required parameter.
  What is not known is passed as unknown, never as a plausible stand-in.

## Input and output

- **Computation sits apart from input and output.** The logic takes values and returns
  values. Reading, writing and calling a service happen in a thin caller. The logic can then
  be tested with no fakes, in the unit stage (`testing-principles`).
- **Check data where it enters the part, not in every function.** Inside, code trusts what
  the entry check let through. No handling for a case that cannot happen: such a check hides
  the bug it was written for.

## Failing

- **A function fails loudly.** No bare or catch-all handler, unless it re-raises or sits at a
  place made to isolate failures. Never an empty handler. A swallowed error comes back later
  as a wrong answer (`architecture-design`, points 6 and 8).
- **No second path for when the first fails.** If a fallback seems needed, it is a decision
  for the owner.

## Limits a tool holds

- **What a tool can count goes in the linter with a number**: complexity, parameters,
  branches, positional booleans, unused code. `tech-stack` names the rules. In code written by
  agents complexity rises steadily, and asking for quality in a prompt does not slow it. A
  limit in a tool does.
- **A limit that is hit is met, or taken to the owner.** It is never raised to turn a red
  build green.
- **No tool checks the rest**: whether a function does one thing, whether its name matches
  what it does, whether a helper already existed, whether a check was needed. Those are read
  for.
