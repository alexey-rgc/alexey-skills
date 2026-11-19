# Model and training code

Read this when writing a training loop, a model, a data loader, an evaluation, or any code
built on tensors, arrays or data frames.

The frameworks this code is built on work by changing state in place, and code that fights
them is slower and harder to read than code that follows them. So some rules of this skill
bend here. The exceptions below are standing: use them without a line of explanation. They
hold in the system as well as in experiments. Everything not listed still applies.

## What bends

| The rule | The exception |
| --- | --- |
| A function returns a value or changes state, not both | A training or evaluation step may update the model, the optimiser and its counters, and return the loss or the metrics |
| A function does not change its arguments | Tensors, arrays, modules and optimisers may be changed in place where the framework expects it or memory requires it. Say so in the function's first line |
| No class where a function or a record would do; compose before inheriting | A framework's base classes are subclassed as the framework intends: a module, a data set, a sampler, a callback |
| A loose mapping does not cross a function boundary | A framework's own dictionaries may: a batch, a state dictionary, a tokeniser's output. Type them where the framework offers a type, and do not invent new ones |
| Computation sits apart from input and output | Logging and checkpointing may sit inside the loop. The loop is the thin caller |
| A record for data | An array, a tensor or a data frame is not a record and is not wrapped in one. Its shape, type and units are stated where it crosses a function boundary: in the signature where the tools allow, otherwise in one comment |
| Length is a prompt to read again | A long numerical function that follows a published method step by step stays whole, with the method named at the top |

## What does not bend

- **Settings arrive as one frozen record.** Hyperparameters, paths and seeds are fields of a
  configuration record that is parsed once at the edge. No setting is read from the
  environment or a global halfway down the loop.
- **No silent default.** A missing setting, an unknown label or an empty batch stops the run.
- **Randomness is seeded from the configuration**, and the seed is recorded with the output.
- **What can be tested small still is.** The loss, a metric, a transform, a collate function,
  the split rule: each is a plain function of its inputs, kept out of the loop so it can be
  tested in one process on a few rows.
- **The loop does not decide what to train on.** Which data, which split and which model come
  from the configuration, not from a branch in the code.
- **Device, precision and paths are settings**, so the same code runs on a laptop and on a
  GPU host.
- **A notebook is a place to look, not a place to keep code.** What a second notebook would
  need moves into a file.
