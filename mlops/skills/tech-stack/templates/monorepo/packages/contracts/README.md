# packages/contracts

The record shapes that cross a boundary between programs. Each contract is one JSON Schema file
in `schemas/`. The Pydantic models and the TypeScript types are generated from those files and
committed, and a check fails when they are out of date. Both sides are tested over the shared
valid and invalid examples kept here.
