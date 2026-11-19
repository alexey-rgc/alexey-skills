# Data types and classes

Read this when defining or changing a record, a class, an enum or a union, or adding a field
to one.

A record is data: named, typed fields, fixed once made. A class binds changing state to the
behaviour that guards it. Most of what gets written as a class is one of the two done badly: a
function wearing a class, or a record with setters.

## Records first

- **Define the records a part takes in and gives out before the functions that use them.** A
  function built around a precise record needs fewer checks, because the record has already
  ruled cases out. Inside an existing structure the seams are fixed, so settling them first is
  cheap.
- **A record used only inside the part may emerge with the code.** Any record is revised
  freely until a second consumer depends on it. "Defined first" does not mean frozen, and no
  field is added that nothing reads yet. A shape guessed before the problem is understood
  costs more to undo than repetition does.

## Parsing at the edge

- **Parse untrusted input into a precise record once, where it enters.** Parsing returns a
  precise type or fails. A check that hands back the same loose value has to be repeated by
  everything after it.
- **A validating type at the edge, plain immutable records inside.** Validation belongs where
  data is not yet trusted. Inside, a plain record is cheaper and has no hidden conversion.
- **Unknown fields are refused in what the project writes itself** (its configuration, its own
  contracts) **and ignored in what others send.** Refusing catches a typo in your own file.
  Ignoring lets a provider add a field without breaking you.

## The shape of a record

- **One record per state, joined in a tagged union**, in place of one record with a status
  field and optional fields that only mean something in some states. Combinations that mean
  nothing can then not be written down.
- **Handle every variant and let the type checker prove it.** A new variant then fails the
  check at every place that must handle it. That break is wanted: it is the search done for
  you.
- **Records are immutable by default.** A value that cannot change needs no defensive copy
  and cannot be altered behind a caller's back. The freezing both languages offer is shallow:
  a list inside a frozen record can still change.
- **A missing value is `None` or `null`, with that meaning.** Never `0`, an empty string or
  an empty list standing in for it. A stand-in is a wrong answer that passes every check.
- **A loose mapping is not a record.** A dictionary of anything, or `any`, hides its shape
  from the reader and from the checker, and it does not cross a function boundary.
- **A closed set of values that crosses a boundary has an explicit "unknown" member.** An
  older reader then survives a value it has never seen. Unknown is its own state and is never
  folded into a real one.

## Extending a record

"Extendable" names a direction. A set of variants with functions over it makes a new function
cheap and a new variant expensive. Classes with methods do the reverse. No design gives both,
so say which way a type is expected to grow when defining it.

- **A record that is stored or crosses a boundary is extended by adding, never by changing.**
  A new field is optional with a default. A field's type and meaning never change. A removed
  name is never reused. Stored data and older readers keep working.
- **A record that lives inside one part is simply changed.** The type checker finds its
  users. No field, hook or version is added for a need that is only guessed: each optional
  field brings back the vague shape a tagged union removes, and a default hides missing data.
- **Only a test against saved old data shows that a changed record still reads it.** No type
  checker can.

## When a class is warranted

- **No class where a function or a record would do.** A class adds a constructor, a lifetime
  and a place for state to hide. It earns that when an invariant must hold across changes,
  when a resource has a lifecycle, or when several functions pass the same state around.
- **A record may carry what depends only on its own fields**: derived values, its own
  invariants, alternative constructors. It carries no input or output and no persistence. It
  can then be tested with no setup.
- **Compose before inheriting.** Subclass only for a true specialisation. For an interface
  the project does not own, describe the shape it needs and accept anything that fits.
- **The stored shape, the input and the output are separate records when they change for
  different reasons.** One shared record ties a database column to a public field. Weigh this
  against bloat: three identical copies with no reason to differ are one record.

## Shared between languages

- **A record used from two languages is generated from one definition, a JSON Schema file,
  never written twice.** The generated file says so and names the command. A check regenerates it and fails when the
  result differs (`testing-principles`, boundary checks). Rules written as code, such as a
  custom validator, do not cross: only the shape does.

## The kinds of record

Language features are named here. `tech-stack` names any library.

| Kind | For | Checks at run time | Main trap |
| --- | --- | --- | --- |
| Python dataclass, frozen | A plain record inside a part | No | A field without a default after one with a default fails, also through inheritance. Keyword-only fields avoid it |
| Python `TypedDict` | Typing a dictionary the project does not own | No | Extra keys are allowed |
| Python `NamedTuple` | A small positional value | No | It is a tuple: a new field breaks unpacking |
| A validating model | Parsing at the edge | Yes, usually when created and not when a field is assigned | It may convert types and drop unknown keys by default |
| TypeScript `type` or `interface` | Shapes; `type` also unions | No | `readonly` is not enforced when assigning, so an alias can still mutate |
| TypeScript discriminated union | Variants | No | Without an exhaustiveness check a new member passes silently |
| A schema with an inferred type | Parsing at the edge, with the schema as the one source of the type | Yes | A transform makes the input and output types differ |
