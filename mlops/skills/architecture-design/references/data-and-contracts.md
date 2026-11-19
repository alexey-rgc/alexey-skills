# Data, state and contracts

Read this when the design stores data, passes data between parts, changes a schema or sets
access.

## Truth and derivation

- **Every data set is a source of truth or derived**. For derived data, name the
  inputs and the code that produce it. Derived data can be thrown away and rebuilt. A source of
  truth cannot.
- **Keep raw inputs exactly as received**, for a stated retention period, and make every later
  table or file re-creatable from them. With the observations kept, any derived error
  can be repaired by recomputing.
- **Store incoming files and outgoing files separately, for reference**, and keep intermediate
  data where it will be needed for cross-checking.
- **A published version has an identifier that is never reused** and always returns the same
  bytes. "Latest" is never the only way to refer to data. A mutable name gives two
  readers different data under the same reference.
- **Record with every output what produced it**: the versions of the code,
  configuration, prompts and models, and the identifiers of its inputs. Without that an output
  cannot be reproduced or explained.
- **Every source of truth has a backup, and a restore that has been tried.** Name the backup
  and how often it runs for each one. Stored files are backed up on their own wherever the
  database's backup does not cover them. A backup nobody has restored from is a hope.

## Contracts

- **Data that crosses a boundary between parts is a contract**: a table another app
  reads, a file, a job payload, a response. It has a written schema and a version. Once data
  has left the part that wrote it, it is read by code that part does not control.
- **Define a contract once, as a JSON Schema file.** The types each language uses are
  generated from that file, and data is checked against the file itself or a validator
  generated from it. Nothing is written by hand beside it. Hand-written copies drift.
- **Check data against its contract where it enters a part**. Reject or set aside what
  fails, with a recorded reason. Never drop a record quietly.
- **Some settings are contracts in disguise**. A rule that later work
  is built on, such as the rule that splits data into training, validation and test sets, is
  frozen: changing it invalidates what rests on it (held-out data, purchased labels). Mark such
  rules as frozen and change them only at a planned migration point.

## Schema change

- **Every schema change is a small numbered migration** kept in version control with the
  code, in the `supabase/` folder at the repository root. Nothing changes a hosted database by
  hand. The migrations are then the record of what each database contains.
- **Migrations go out before the code that needs them**, and a migration must also work with
  the older code that is still running.

## Writes that are safe to repeat

- **Every job and every write has the same effect run twice as run once**. A caller
  that gets no answer retries, so assume each request arrives at least once.
- **A request to do something carries a unique key chosen by the caller**, stored in the same
  transaction as the effect. Guessing duplicates from the content fails when two
  identical requests are both intended.
- **A write requested through an agent tool is two steps**: a preview that
  changes nothing, then a separate named confirmation that executes it and reads the result
  back. A saved plan grants no permission.

## Access (starting rules)

A project's own access and security rules come first. Where it has none yet, these hold:

- Decide who may read and write each kind of data before choosing a structure.
- There are two tiers of access. Operators are the owner and the project's own programs: its
  jobs, pipeline stages and services. They have the same access across everything the project
  holds. Everyone else, people and outside systems alike, gets selective access.
- Selective access is set per kind of user, by policy. Each kind of user is a role, and
  policies on the tables and stored files say what that role may read and write. A new kind
  of user means a new set of policies. Nobody gets an access of their own: no grant for one
  person, and no credential made for one user or one outside system.
- Which of the project's own programs writes which table is a rule of the design, one writer
  per table. It is not kept by giving each program its own credential.
- Each environment has its own keys. Production's are held only by the programs that run in
  production, on no laptop and in no other environment, and that is what keeps writes to
  production data inside production.
- Everything sits behind the sign-in, data included. No data ships in a public
  file or in the application bundle.
- A new table starts with no write access for the roles browsers use. Access
  takes an explicit grant, and deployment fails if a table is writable by those roles with
  nothing constraining it.
- Never write into a schema that a provider manages, such as the authentication service's own
  tables. Hold roles in a table of your own, linked to the user.
