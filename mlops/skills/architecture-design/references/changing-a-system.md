# Changing a system that is in use

Read this when replacing, migrating or restructuring a system people already depend on.

- **Say what must stay the same, in writing, before starting**: which outputs must
  match, on which reference inputs, to what tolerance, and which old behaviours are being
  dropped on purpose. "Same as before" with no scope grows without limit and carries old
  mistakes across. A scoped statement can be tested.
- **Prove the new part against the old one before switching**: run both on the same
  inputs and compare the results automatically. A comparison catches behaviour nobody thought
  to write down.
- **Replaced code is frozen**. It is not edited. It is kept only as a
  reference and moves to a read-only archive once the new system no longer reads it.
- **List every piece of temporary code written so old and new can coexist** (adapters,
  writes to both old and new, compatibility views), each with the condition for removing it.
  Remove it when the condition is met. A transition that is never finished leaves the system
  worse than before.
- **Expect to redo the first version of a new kind of part**. Keep it cheap and mark
  in the design which parts are provisional.
- **After the change, compare the code with the documented structure** and fix one or
  the other.

The first step of any such change is grounding: see [grounding.md](grounding.md).
