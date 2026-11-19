# Boundary checks

Read this when a boundary of the system needs a check: who may import what, the one package
that reaches a database or a paid service, the one function behind a costly side effect, a
contract between parts, or who may read and write which data.

`architecture-design` says which boundaries a system has. This file says how each is checked
and how the check is trusted. `tech-stack` names the tool. Every kind of boundary below gets a
check, and every check is tested.

## What holds for every boundary check

- **A boundary gets its check in the change that creates it.** A rule that nothing enforces
  is followed until the first agent that has not read it.
- **Test the check: plant the violation once.** Put the forbidden import in the wrong folder,
  or try the refused write, watch the check go red, then take it out. A check that was never
  red may be checking nothing.
- **A rule that matches nothing is broken.** A renamed folder or a typo leaves a rule that
  passes for ever. After a folder or a package is renamed, plant the violation again.
- **Violations that already exist are listed beside the rule, and the list only shrinks.** A
  new one fails. An entry that no longer matches anything is removed.
- **Few rules, one per boundary the design names.** Rules nobody can explain get switched off.
- **An exception is written beside the rule with its reason.** Granting one is the owner's.
- **An import rule catches accidents, not intent.** It does not see a dynamic import or a
  plain HTTP call. Where a miss costs money or leaks data, add a check that cannot be walked
  around: a database policy, a build that fails, a credential only one program holds.

## Import health

Lint rules, in the unit stage. They run in one process and fail the push.

- **Direction.** Apps and sidecars import packages. A package never imports an app or a
  sidecar, and no app or sidecar imports another. Ban each app's and sidecar's own name
  everywhere, and lift the ban only inside its own folder.
- **Nothing imports from an experiment.**
- **No cycles.** Switch on the cycle report of the type checker or the linter.
- **A part imports only what it declares.** Where the package manager does not refuse an
  undeclared import by itself, a lint rule does.

## One door, one path

- **One door to each piece of infrastructure.** The database client, the storage client, the
  model provider's library and the GPU provider's client are each imported by one package.
  Ban the library everywhere else with a lint rule, and declare it as a dependency of that one
  package only. Unit stage.
- **One path for every costly or dangerous side effect**: a paid model call, powering on paid
  hardware, sending a message, delivering to a client. Each goes through one function, and
  four checks hold it there:
  1. The ban above, so a second call site fails the push.
  2. Small tests of the function itself, with a fake behind it: it refuses when its switch is
     off, it stops at its cap, it writes its log, and its dry run changes nothing. Unit stage.
  3. The rerun test: the work run twice makes one paid call, counted on the fake.
     Pull-request stage.
  4. The credential. Only the program that owns the path holds it, and no automatic stage of
     the pipeline holds a paid one, so a path the ban missed fails instead of spending.
- **Writing to production data has no single function**, because every program that runs in
  production does it. It is held by keys instead: production's key is held only by the
  programs that run in production, on no laptop and in no other environment. The check is an
  inventory of where that key is set: the production settings of the hosting platforms, and
  nowhere else. Which program writes which table is the rule at the end of this file.
- **The stand-in for a paid service refuses to start outside preview.** A small test sets the
  environment to staging and to production and expects the refusal. Unit stage.
- **Server and browser.** The module that holds the secret key is marked server-only, so the
  build of the change fails if it reaches a browser bundle. The key never sits in a variable
  the browser can read.

## Contracts between parts

- **Both sides are tested against one shared set of valid and invalid examples**, as
  [writing-tests.md](writing-tests.md) describes. Unit stage.
- **The types each language uses are generated from the one JSON Schema file.** The check
  regenerates them and fails when the result differs from what is committed. Unit stage.
- **The entry check is tested with the invalid examples**: each is refused, with its reason
  recorded. Unit stage.
- **A test double and a stand-in are checked against the real service on a schedule.** Where
  the service is paid, that is a paid test.
- A boundary check says who may talk to whom. A contract test says that what crosses still
  fits. A boundary needs both.

## Access rules

Two tiers. **Operators** are the owner and the project's own programs: they have the same
access across everything. **Everyone else** gets what the policies for their kind of user
allow. Access is never granted to one person.

Tested in the pull-request stage, in `tests/deployment/`, against the pull request's own test
database:

- **For every kind of user, a denial test per table and per action.** The test signs in as
  that user, tries the read or the write and gets nothing, and a user who is allowed still
  can. A signed-in user with no role is refused everywhere.
- **Tests sign in as the user.** A test that connects with the operators' key passes every
  policy and proves nothing about anyone else.
- **The inventory, over every table and bucket**: row-level security is on, a signed-out
  visitor holds no right, and what each kind of user may do matches the project's access
  table. A table the access table does not name is open to operators only.
- **No access of one's own.** The inventory also fails on a policy or a grant that names one
  person.
- **Operators' access stays with operators.** The server-and-browser check above keeps the
  operators' key out of anything a user's browser loads.

Which of the project's own programs writes which table is a rule of the design, one writer per
table. All of them hold the operators' access, so the database cannot keep that rule, and no
check here does. It is the one boundary in this file held by review. If it starts to be
broken, a database role per program is the fix, and that is a decision for the owner.

## Where each check runs

| Boundary | Check | Stage |
| --- | --- | --- |
| Import direction, cycles, declared dependencies | Lint rules | Unit |
| One door to infrastructure | A lint rule banning the library outside its package | Unit |
| One path for a costly side effect | The same ban; small tests of the one function; the rerun count; no paid credential in automatic stages | Unit, pull request |
| Production's key | An inventory of where it is set | Pull request |
| The stand-in for a paid service | A test that it refuses to start in staging and production | Unit |
| Server and browser | The build fails | Pull request |
| Contracts between parts | Shared examples on both sides; generated types up to date | Unit |
| Access rules | Denial tests as each kind of user; the inventory | Pull request |
