---
name: architecture-design
description: >-
  How to approach architecture and system design. Use whenever a new system, service, app,
  pipeline or major restructure is proposed, planned or being built: deciding how to split a
  system into parts, adding or removing a deployed part, a data store, a queue, a GPU host, an
  external dependency or a contract between parts, planning a migration or rewrite, writing a
  design doc or a decision record, laying out a new repository, or turning a prototype into a
  real system. Also use when asked "how should we structure this" or to review a proposed
  design, when deciding what runs in preview, staging or production, how code and models
  reach production, and when starting, running or promoting an experiment or a prototype
  (the lighter rules for exploratory work are defined here). Not for implementing or fixing
  a part inside an existing structure (that is functional-coding).
---

# Architecture and design

This is a way of approaching architecture work. It is guidance with reasons, not a
rulebook. Use judgement. When the situation calls for something else, do that and say why in
one line. If following a point here would make the system more complicated without reducing a
risk you can name, the point does not apply.

**The owner**, throughout this skill, is the person who actively maintains and works on the
project. They approve its design. On a team it is whoever holds the decision
for the part in question. If it is not clear who that is, ask before any design work starts.

Where a project already has its own place and form for design docs, decision records or lists
of temporary code, use them. The locations named in this skill are for projects that have none.

## Start by sizing the work

Most work is not architecture. Treating it as architecture wastes effort and adds structure
nobody asked for. Look at the code first, then decide which case you are in and say so in one
line.

| Case | Signs | What to do |
| --- | --- | --- |
| **Prototype or one-off** | A script, experiment or spike that answers a question. Run by hand, safe to delete. | Keep it flat and disposable, in the experiments area. No layers, packages, queues or design doc, and lighter rules throughout. Three things still hold: it reads real data only as a snapshot and never writes to shared or production data, it is labelled as an experiment, and anything it spends goes through the system's one path for that (point 7). The whole lane is in [references/experiments.md](references/experiments.md). |
| **Change inside an existing structure** | A fix, a function, a stage, a screen, a compatible field added to an existing contract. The parts and how they connect stay the same. | Use `functional-coding`. No design doc. |
| **Architecture work** | Adds or removes a part that is built and deployed on its own, a data store, an external dependency, a contract between parts, or a new kind of runtime (a queue, a GPU host). Or restructures or replaces a system in use. | The rest of this skill. |

Four points below hold at every size, a one-line fix included: hard-to-reverse decisions are
the owner's (4), no fallback paths (6), one path for costly side effects (7), and no silent wrong
answers (8). A small change that touches stored data, a contract or a background job also reads
the reference file for it. At that size a question for the owner is one message in chat: the
decision, one recommendation, and what happens if no answer comes.

A prototype becomes a system when it is rerun on a schedule, something else depends on its
output, it is deployed, or its output goes to a client. When you see that happening, say so and
ask the owner whether to promote it. Do not quietly grow infrastructure around a prototype.

## What matters most

**1. Simplicity is king.** The core of a system is the simplest structure that meets the needs
that are real today. Complexity comes later, on top of the core or as an extension beside it,
and each addition is tied to a need you can name. Every extra part has to be built, watched and
repaired by the people who own the system and their agents, and simple systems that work can grow where complicated
ones built in one go usually fail. In practice: the fewest separately deployed parts, a direct
call before a queue, recomputing everything before writing incremental-update logic when
compute is cheap, and no abstraction layer before a second implementation exists. Design for
about ten times today's volumes, not a hundred.

**2. Design against the top risks, and settle them with the owner.** How much design is enough is
a question about risk. Write the three to five ways this could fail as failures someone could
observe ("the three-hour job dies at hour two and starts again", not "reliability"). For each
one, propose how to reduce it and what evidence would show it is reduced. Take that list to
the owner before settling the structure: they decide which risks matter and how each is approached.
Then spend the design effort on those and nowhere else, and put the first prototype on the
riskiest unknown, not the easiest part. Stop designing when everything still open is cheap to
reverse or cheaper to learn by building.

**3. Get a small core right before adding to it.** The core is the thinnest chain that runs end
to end for one named scope (for example one category from one source): the crudest version of
every part, connected, so that one real item goes from input to result. It is days of work, not
weeks. Build that first, because the worst surprises are in how parts connect. The one thing
that may come before it is a throwaway probe of an unknown that could sink the design (point
2). Then make the core work properly inside its scope. Only then widen the scope or add parts.
Write down what is in
the core, the check that shows it is right, and what is left for later on purpose. Expect to
redo the first version of a new kind of part, so keep it cheap and mark it provisional.

**4. Hard-to-reverse decisions are the owner's. Cheap ones are yours.** Sort every design decision
into one of the two. Decide the cheap ones, note them and move on. Bring the hard ones (the
source of truth for some data, a contract, a new deployed part or provider, anything that
deletes or migrates data) with alternatives: one decision per line, exactly one recommendation,
and what happens if no answer comes. Do not ask what the repository or a quick probe can
answer. Do not build a new architecture from a design the owner has not approved; an unattended run
stops at the written design.

**5. Understand the system from what runs, not from what is written about it.** Documents and
briefs are claims to check. Start from the entry points, follow one real run end to end, read
the schema as it is deployed, and list where the documents disagree with the code. See
[references/grounding.md](references/grounding.md).

**6. No fallback paths by default.** This is where agents over-engineer most: "if X fails, try
Y" branches, default values that hide missing data, retries at every layer, compatibility shims
for cases nobody has seen. Code that runs only after a failure is the least tested code in the
system, and it hides the failure it was written for. Make the main path reliable, or fail
loudly where the caller can see it. If you believe a fallback is needed, name the failure it
serves and bring it to the owner as a decision. Two things are not fallbacks. One retry layer on a
call that is safe to repeat is the main path made reliable. A safe default for a setting that
could not be read is a value and not a second path, as long as the failed read is reported.
Where no value is safe because a wrong one would be a wrong answer (a currency, a unit, a
version), refuse instead of assuming.

**7. One path for every dangerous or costly side effect.** Sending a message, calling a paid
model, starting a GPU host, delivering to a client: each goes through exactly one function.
That function is the only place where the check, the cost cap, the log and the dry run can
live, and a second path skips all of them without anyone noticing. A test fails when a second
path appears. Writing to production data is not on this list, because it is the ordinary work
of every program that runs in production. It is kept safe another way: only production's own
programs hold production's key, and each table has one writer.

**8. A silent wrong answer is worse than a crash.** A crash stops at once. A wrong value flows
into labels, training data and client deliveries and is found weeks later. So: check data where
it enters a part and reject or set aside what fails, with a recorded reason; never drop a record
quietly; do not let a job that did nothing report success; and for each thing a change touches,
say when it would break: at build time, at run time, or silently.

## The shape of the work

For architecture work the order below usually holds. It is not a checklist. Skip what the size
of the change does not need, and say what you skipped.

1. **Ground.** Read the system as built ([references/grounding.md](references/grounding.md)).
   Treat the brief as a hypothesis and map what the change would touch.
2. **State the need.** Goals, non-goals, and the qualities that will decide the structure,
   written as scenarios with numbers and ranked (five at most). The owner confirms the ranking.
   See [references/risks-and-drivers.md](references/risks-and-drivers.md).
3. **Risks, with the owner.** As in point 2 above.
4. **At least two candidate structures** that differ in a real way. For each, say which ranked
   scenarios it helps and which it hurts. A candidate with no downside has not been analysed.
   When something in use is being replaced, one candidate is always to keep it and fix what is
   wrong, argued at its best.
5. **A short design doc**, always read by someone who did not write it (an agent in a fresh
   context counts), then approved by the owner. Format and limits are in
   [references/design-doc.md](references/design-doc.md). A change small enough to explain in
   one paragraph gets that paragraph in chat and no document.
6. **Build the core** for the scope you named, make it right, then extend.
7. **Record each hard-to-reverse decision** when it is made, one file per decision
   ([references/decisions-and-diagrams.md](references/decisions-and-diagrams.md)).

This makes two stops for the owner, not five. Steps 1 to 3 reach them as one message: the
summary of the system as built, the ranked scenarios and the risk list. Step 5 is the second
stop. For a small new system (one part, nothing in use to replace) the two may be one message,
with the risks, the candidates and the design together. Nothing is built before the owner approves.

## Defaults for the structure

These are starting positions. Each has its reasons and the cases for departing from it in the
reference file named.

Parts and boundaries ([references/boundaries.md](references/boundaries.md)):
- One repository and the fewest separately deployed parts. Add one for a named reason: a
  different language or runtime, different hardware, independent failure or scaling.
- Split by what is likely to change, not by the order of processing.
- What varies is data. Differences per source, customer, category or order live in
  configuration that a generic structure reads. The fixed structure is designed to hold that
  variability.
- Shared infrastructure (database access, storage, configuration loading) lives in one package
  per concern, used by every app and sidecar.
- Third-party and black-box dependencies sit behind an interface the project owns.

Data ([references/data-and-contracts.md](references/data-and-contracts.md)):
- Every data set is either a source of truth or derived. Raw inputs are kept as received and
  everything derived can be rebuilt from them.
- Data that crosses a boundary between parts is a contract: a written schema with a version,
  defined once, checked on entry.
- Every job and every write is safe to run twice.
- One part owns and writes each data store.

Runtime ([references/runtime-and-failure.md](references/runtime-and-failure.md)):
- A long job leaves a durable record of its progress and can resume from it.
- A job runs through the same entry point and code path wherever it runs.
- Every call to another service has a timeout. Retries happen at one layer only.
- Configuration and secrets live outside the code. Secrets are referred to by name only.
- Three environments, told apart by what they do: preview tests the code on fake data,
  staging trains models on a copy of real data, production runs live. One branch, `main`, is
  the release source. Observe the deployed revisions after each rollout. A model goes live when its build passes the qualified evaluation policy.

## Where agents go wrong here

- **Fallbacks and defensive machinery** nobody asked for (point 6). Checking data where it
  enters and failing loudly is not that; it is point 8.
- **A first build that is the whole system.** The core is the thin chain of point 3.
- **Structure for later**: a queue, a service, a plugin system or an abstraction layer for a
  need that is not real yet. Check only that today's design does not block it.
- **Long documents.** A design doc that is not read protects nothing. Numbers, not adjectives.
- **Invented certainty**: a box or an arrow added so a diagram looks connected, a fact taken
  from a README and stated as true. Mark what is unknown as unknown.
- **Deciding what is the owner's**, or asking them what a look at the code would answer.
- **Fixating on one line of this skill** at the cost of the task. The points above serve
  simplicity and the named risks. When they stop doing that, drop them and say so.

## Reference files

Read only what the task in front of you needs.

| File | Read it when |
| --- | --- |
| [references/grounding.md](references/grounding.md) | The work touches a system that already exists. |
| [references/risks-and-drivers.md](references/risks-and-drivers.md) | Writing the scenarios, the risk list for the owner, or comparing candidates. |
| [references/design-doc.md](references/design-doc.md) | Writing or reviewing a design doc. It has the format and its limits. |
| [references/design-doc-example.md](references/design-doc-example.md) | You want to see one finished design doc. |
| [references/boundaries.md](references/boundaries.md) | Deciding the parts, the packages, the deployed units and what may depend on what. |
| [references/data-and-contracts.md](references/data-and-contracts.md) | The design stores data, passes data between parts, changes a schema or sets access. |
| [references/runtime-and-failure.md](references/runtime-and-failure.md) | The design has background jobs, queues, GPU work, calls to other services or secrets, or decides what runs in which environment. |
| [references/ml-systems.md](references/ml-systems.md) | The design trains, publishes or serves a model, adds a new scope to a model already settled, buys answers from a paid model, or stores human judgements. |
| [references/experiments.md](references/experiments.md) | Starting, running or promoting an experiment, a prototype or a spike, or a rule seems to stand in one's way. |
| [references/decisions-and-diagrams.md](references/decisions-and-diagrams.md) | Recording a decision, drawing the system, or reviewing a design. |
| [references/changing-a-system.md](references/changing-a-system.md) | Replacing or migrating a system that is in use. |
| [references/repo-layout.md](references/repo-layout.md) | Laying out a repository for a system that needs modularity, or promoting a prototype. |

## Companion skills

- `functional-coding`: implementing or adjusting a part inside an existing structure.
- `testing-principles`: a boundary worth keeping deserves a check that fails when it is broken
  (an import check, a test on who may write where). How to write and trust such checks belongs
  there, and so does the layout of the tests folder.
- `tech-stack`: which products to use, and the repository layout with ready-to-copy templates.
  This skill says what a part must do, not which product does it. The layout in
  [references/repo-layout.md](references/repo-layout.md) follows that skill's.
- `frontend`: the screens of a web app: who may see what, the design document, the component
  library, and React and Next.js practice.

Access rules and security are a project's own to set. Where it has none yet, the starting rules
at the end of [references/data-and-contracts.md](references/data-and-contracts.md) apply.
