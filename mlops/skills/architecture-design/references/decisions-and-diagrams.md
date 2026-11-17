# Decisions, diagrams and keeping the design true

Read this when recording a decision, drawing the system or reviewing a design.

## Decision records

Someone who meets an unexplained decision can only accept it blindly or reverse it blindly. A
short record with the reasons removes both.

- **Where**: in the project, under `docs/decisions/`, one file per decision
  (`0007-rankings-in-object-storage.md`). Not one growing log file: a single file bloats and
  stops being read.
- **Which decisions**: those that affect structure, a ranked driver, a dependency, an
  interface or the way the system is built. One decision per record, one page at most.
- **What a record holds**: the context, the decision, its status, its consequences,
  the serious alternatives that were rejected and why, and what change in circumstances should
  reopen it.
- **The rejected options and the unverified premises are the point**. Nothing
  else captures them. The record is not a task log and does not narrate what a diff already
  shows.
- **The body of an accepted record is never edited**. To change a decision, write a
  new record that supersedes the old one and names it. The one change made to the old record
  is a status line naming its replacement.
- **Superseded is not the same as invalidated**. Superseded: circumstances
  changed and a better decision replaced it. Invalidated: a premise turned out to be false.
  When that happens, everything that rested on the premise is suspect, including later
  decisions built on it.

## Diagrams

One picture cannot describe a system. A single drawing that mixes running programs, code
modules, machines and data flows cannot be read as any of them.

- **One diagram for a change inside an existing system**: the parts it touches and what flows
  between them.
- **Two diagrams for a new system**: the system and what surrounds it, and the
  separately running applications and data stores inside it. When the system is a single
  running part the second would repeat the first, so draw the main scenario's runtime view
  instead. Deeper diagrams only where a named risk needs one; they go stale fastest.
- **Add a runtime view of the most important scenario** (one order passing through the
  pipeline) and a deployment view when the system runs on more than one host. Leave
  out any view that would repeat another.
- **Each view answers one question.** An interactive map may hold several views, as long as the
  reader sees one at a time and can tell which.
- **Label everything**: a title with the diagram's type and scope, a legend, each box
  with its type, its job and its technology, each arrow one-directional and labelled with what
  flows along it.
- **Draw what is unknown as unknown**. Mark inferred links differently from
  verified ones. Never add a box or an arrow to make the picture look connected.

## Keeping the design true

- **The file an agent loads in every session stays short**. It holds what cannot be
  read from the code and points to the design documents. It does not restate them.
- **A structural rule worth having is an automated check**: who may import what, which
  role may write which table, which path a side effect takes. A rule that nothing enforces is
  followed until the first agent or person who has not read it.
- **A rule stated in prose needs a test that fails when the code stops obeying it**, and the
  test isolates that one rule. Read a rules file against the code it governs, not on its own.
- How to write and trust these checks belongs to `testing-principles`. This skill only says
  which boundaries deserve one.
- **At intervals, compare the code with the documented structure**. List the
  departures, then either fix the code in small changes or supersede the decision. Drift
  compounds, because later work copies it.

## Reviewing a design

Trace each top-ranked scenario and each top-ranked failure through the proposed structure, and
write down the risks and trade-offs found. A structure is judged against what it must
do, not against taste.
