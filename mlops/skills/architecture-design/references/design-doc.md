# The design doc

Read this when writing or reviewing a design doc. One finished example is in
[design-doc-example.md](design-doc-example.md). Follow its shape and density.

## When to write one

Write one for architecture work. Skip it when the change is small enough to explain in
one paragraph: give that paragraph in chat, with the alternative you did not take, and proceed.

The doc exists so that the thinking can be checked before code hides it. It earns its place
through the trade-offs it shows. A doc with no real alternative in it is an implementation
manual, and nobody needs that written twice.

## Limits

The doc is useless if it is not read, so it is short and dense.

- **Length**: five pages at most, about 2,500 words. A change inside an existing
  system should come in well under that. Two things stay out of the doc so it can be this
  short: the system-as-built note, which is its own file ([grounding.md](grounding.md)), and
  everything settled after approval, which goes in decision records.
- **It opens with the decision asked for.** The reader knows in the first three lines what they
  are approving.
- **Numbers, not adjectives.** "40 minutes", "£6 a run", "three parts to operate". Never
  "fast", "robust", "scalable".
- **Every statement about the existing system carries a reference** a reader can follow, or is
  marked as unchecked.
- **Tables for comparisons, short sentences for the rest.** No paragraph that restates the
  brief. No history of how the design was reached.
- **No implementation detail**: no file lists, function names or step-by-step build
  instructions. Those belong to the plan that follows approval. The shape of a contract (its
  fields, or one example of it) is design and belongs here.
- **No empty sections.** If a section has nothing to say for this change, delete it.
- **It stands on its own.** A reader who never saw the conversation can follow it.

## Parts

Use these parts and no fixed others. Drop any that would be empty.

1. **Decision asked for.** One or two lines.
2. **Context.** A few lines on what exists today and what is wrong or missing, pointing to the
   system-as-built note for the facts and their references.
3. **Goals and non-goals**.
4. **Drivers.** The ranked scenarios with numbers, five at most, and what is not being
   optimised.
5. **Risks.** The table from [risks-and-drivers.md](risks-and-drivers.md): failure, how it is
   reduced, evidence.
6. **Options.** At least two, in one table: what each helps, what each hurts, what each adds to
   operate. When something in use is being replaced, one option is to keep it and fix it. Then
   the recommendation and when the rejected option would become right.
7. **Structure.** The diagrams [decisions-and-diagrams.md](decisions-and-diagrams.md) asks
   for, with every box and arrow labelled.
8. **Data and contracts.** What is stored, what crosses a boundary, what is the source of
   truth.
9. **Build stages.** The core first: the thinnest end-to-end chain for the named scope, days
   of work, with the check that shows it runs. Then what makes it right. Then the extensions.
   Then what is not planned.
10. **Decisions for the owner.** One per line, one recommendation each, and what happens if no
    answer comes. Nothing here that the repository could answer.

## Review and approval

- Always have the doc read by someone who did not write it. When that reader is an
  agent, give it the document in a fresh context, not the conversation that produced it. A
  reviewer who shares the author's context shares the author's blind spots.
- Ask the reviewer to trace the top scenarios and the top risks through the structure and
  report where it fails, not to comment on style.
- Check each finding against the code before acting on it. Then weigh it like any other
  addition: fix a wrong fact, and fix what serves a confirmed risk or a ranked scenario. List
  the rest as open. A review is not a reason to grow the design.
- If a fix changes something the owner already confirmed, say so at the top of the doc. If the
  revision changed the structure, have it read once more.
- Building starts after the owner approves. An unattended run stops at the written doc.

## After approval

The doc describes a proposal and is not edited once approved. What the owner decided, what
changed during the build and any error found in the doc go in decision records. Once the
system exists, the decision records and the code are the truth.
