"""The pipeline's one entry point: `uv run pipeline <stage>`."""

import sys


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        print("usage: pipeline <stage>", file=sys.stderr)
        return 2
    print(f"stage {args[0]}: nothing to run yet")
    return 0


if __name__ == "__main__":
    sys.exit(main())
