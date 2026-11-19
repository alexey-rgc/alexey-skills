# Parts and boundaries

Read this when deciding the parts of a system, its packages, its separately deployed units and
what may depend on what.

## Choosing the parts

- **Split by what is likely to change, not by the order of processing**. List the
  decisions that are hard to make or likely to change (the shape of each source's feed, where
  results are stored, which model provider is called) and give each to one module to hide. A
  split by processing step spreads every such decision across many modules.
- **Keep two structures apart**: stages as units of execution and retry, and code
  modules as holders of decisions. A pipeline's stages are real things to run and rerun. The
  decisions several stages share (storage format, provider access, configuration loading) live
  in modules those stages use.
- **A module's interface is much simpler than what it does**. A module whose interface
  is as large as its body hides nothing. Merge it or remove it.
- **One meaning per word per context**. "Product" in a classifier is not "product" in
  a ranker or a client report. Do not force one shared record on all three; translate at the
  boundary. A shared table is fine until the meanings actually diverge.
- **Test a boundary against the changes expected most often**. A change that will
  happen often should touch one part.

## What varies is data

Reusable pieces of data and functionality do not belong in a rigid structure. The rigid
structure (code, schema, folder layout) is designed to hold the variability instead. Anything
that differs per source, customer, category, order or model lives in configuration or tables
that a generic engine reads. Adding a variant then means adding data. A variant named in code,
in a column name or in the schema is a sign the structure is too rigid.

Configuration that carries domain knowledge is code: validate it when it is loaded,
version it, review changes to it and test it. It grows larger than the code around it and is
the usual home of silent errors.

## Deployed parts and packages

- **One repository and the fewest separately deployed parts**. Each deployed part adds
  deployment, monitoring and failure handling. Add one for a named reason: a different language
  or runtime, different hardware, independent scaling, failure isolation, a different release
  cadence. Responsibilities stay separate inside a deployed part through modules; separating
  responsibilities does not require separate deployments.
- **The exception**: when the domain is well known and the system is certain to be
  large, defining separate units from the start can be right, because boundaries inside one
  codebase erode. Treat that as a hard-to-reverse decision and bring it to the owner. Even then,
  the first thing built is the thin end-to-end core, not each unit in turn.
- **Several programs in one repository** is the usual shape when the runtimes force more than
  one. What people use (a web app, a command line) goes under `apps/`. Everything else that
  runs goes under `sidecars/`: job definitions, pipeline code, one service per workload that
  needs its own hardware. Everything shared goes in `packages/`. The number of apps and
  sidecars is the minimum the runtimes force. See [repo-layout.md](repo-layout.md).
- **Shared infrastructure lives in one package per concern**: database access,
  storage, queue, logging, configuration loading. The package exposes an entry point for each
  language and runtime that needs one. Every app and sidecar uses the package. None talks to
  the infrastructure on its own.
- **Dependencies point one way, with no cycles**. A lower-level module never imports a
  higher-level one. Apps and sidecars depend on packages; packages never depend on them, and
  no app or sidecar imports another.
- **Boundaries inside a deployed part are held by a tool, not by convention**: a check
  that fails the build on a forbidden import. Agents copy whatever pattern they find, so an
  unenforced boundary erodes quickly. When a subsystem is due to be carved out later, forbid
  imports into it from the rest now. How to write these checks belongs to
  `testing-principles`.

## Where to put an abstraction

Two pulls: keep domain logic free of the web framework, the database client and the job
runner, and do not add an abstraction layer before it is needed. Resolved as:

- **Wrap from the start**: third-party and black-box packages such as model providers and ML
  libraries; shared infrastructure (the packages above); and every dangerous or costly
  side effect.
- **Elsewhere, no layer** until there is a second implementation or a test that needs one.

**One path for each dangerous or costly side effect**. Sending a message,
calling a paid model, starting paid hardware, delivering to a client: each goes through
exactly one function, and a check fails if a second path appears. That function holds the
permission check, the cost cap, the log and the dry run. Writing to production data is the
ordinary work of production's programs and is not funnelled through one function: it is held
by who has production's key and by one writer per table (below).

## Interfaces and ownership

- **Assume every observable behaviour of an interface will be relied on**. Expose as
  little as possible and write down what is promised.
- **One part owns and writes each data store**. Other parts read through that part's
  interface or through a declared read path. A database shared freely couples everything that
  touches it to one schema. This is about who may write which data, not about the access
  package: every app and sidecar reaches the database through the one database package, and inside that
  database each table or bucket has one part that writes it.
- **One person answerable for every part, and a part small enough to hold**: one person, or one
  agent session given the contract and the code, can keep all of it in view. A part too large
  to hold gets changed without being understood.
