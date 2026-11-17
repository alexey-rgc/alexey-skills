"""The app's one entry point: `uv run my-app`."""

import sys


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args:
        print("usage: my-app", file=sys.stderr)
        return 2
    print("my-app: nothing to run yet")
    return 0


if __name__ == "__main__":
    sys.exit(main())
