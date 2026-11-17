# Risks, drivers and trade-offs

Read this when writing the scenarios that decide a structure, preparing the risk list for
the owner, or comparing candidate structures.

## Drivers: what decides the structure

Almost any structure can deliver a given feature. Structures differ in how the system performs,
survives failure, changes and costs to run. Those qualities decide the structure, so they need
to be stated before one is chosen.

- **Write each quality as a scenario with a number**: what happens, under what
  conditions, what the system must do, and a figure that shows it did. "A run over 40,000
  products finishes within two hours and costs under £10", not "scalable".
- **Rank them and keep five at most**. Say which qualities are deliberately not being
  optimised. A design optimised for everything is optimised for nothing.
- **The owner sets the ranking**. You propose it. The ranking carries business priorities
  the code cannot show.
- **State goals and non-goals**. A non-goal is something that could reasonably be a
  goal and is ruled out on purpose. Non-goals stop the design, and the agents building it,
  from drifting into unrequested scope.
- **State volumes as numbers and design for about ten times them**: rows, files, runs
  per week, concurrent users. Guessing a hundred times ahead buys complexity now.
- **Account for every load that grows when the system grows tenfold**: database
  reads and writes, compute per run, model and GPU calls, storage, queue depth, outside
  readers. For each, say where the load lands and what keeps it from taking down the part
  everything else depends on.
- **For a data or ML pipeline, state five things with numbers**: how fresh the output
  must be, how correctness is checked, what one run costs, whether an old output can be rebuilt
  from stored inputs, and how long recovery from a failed run may take.
- **In a system with models, every model, prompt, threshold and data set is an input** whose
  change can alter behaviour elsewhere. Count re-evaluation into the cost of any
  change.
- **Who may read and who may write each kind of data** is a driver too. The starting
  rules are at the end of [data-and-contracts.md](data-and-contracts.md).

## Risks: the conversation with the owner

The design effort is sized by risk. The risk list is the main thing the owner reviews
before a structure is chosen, so its form matters.

Bring three to five risks, in a table like this:

| Risk, as a failure someone could observe | Proposed way to reduce it | Evidence that it is reduced |
| --- | --- | --- |
| The job runner kills any task over one hour, and fine-tuning takes three. | Read the provider's limits; run a two-hour dummy task. | The dummy task completes. |
| A rerun after a crash writes the same rows twice. | The stage replaces its whole output for the run. | Kill a run halfway, rerun, row count equals a clean run. |

- A risk is a concrete failure, not a label such as "performance".
- Each risk names a technique (a prototype, a load test, a calculation, reading the provider's
  limits) and the evidence that will retire it. That turns "design more" into a task
  with an end.
- Where outputs become labels, training data or client deliveries, rank a silent wrong value
  above a crash.
- The owner decides which risks matter and how each is approached. They may add risks, strike some,
  or accept one as it is. The design then serves the confirmed list.
- Spend the first prototype on the riskiest unknown.

Sort the decisions the design contains into cheap to reverse and hard to reverse. The
hard ones go to the owner with alternatives, one per line, each with exactly one recommendation
and what happens if no answer comes.

Stop designing when every point still open is cheap to reverse or cheaper to learn by
building. List those points as open and start.

## Comparing candidate structures

- Produce at least two candidates that differ in a real way, not two spellings of one
  idea.
- When the work replaces or rebuilds something in use, one candidate is always to keep it and
  fix what is wrong. Argue it at its best and with numbers, so the replacement has to win
  against the real alternative.
- For each, write which ranked scenarios it improves and which it worsens. A candidate
  described with no downside has not been analysed yet.
- Name the few decisions where a small change swings a driver: batch size, where a
  queue sits, which calls wait for an answer. Those are the ones to prototype and to watch
  after launch.
- Default to the simplest candidate that meets the ranked scenarios. The core stays
  simple. Each part beyond it is an extension tied to a named scenario.
- Prefer brute force when compute is cheap next to engineering time: recompute a whole
  category before maintaining incremental-update logic, unless a ranked scenario forbids it.

A one-page table of candidates against ranked scenarios is enough. See the example in
[design-doc-example.md](design-doc-example.md).
