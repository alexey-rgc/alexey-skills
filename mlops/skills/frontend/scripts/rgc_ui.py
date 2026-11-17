#!/usr/bin/env python3
"""Look up RGC UI components, hooks and tokens from the library's public machine pages.

    rgc_ui.py find table sort        components and hooks matching every word
    rgc_ui.py show data-table        one component's full record, by slug or name
    rgc_ui.py show data-table --json the raw record
    rgc_ui.py tokens                 themes, densities, fonts and the token names
    rgc_ui.py version                the version these pages describe

Reads https://ui.rgclabs.dev/r/*.json, which needs no sign-in. Sends nothing but the request.
The pages describe one release of the library: compare `version` with the version installed
in the project (`pnpm list @rgc-labs/ui`) and follow the installed types where they differ.
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request

BASE = "https://ui.rgclabs.dev"
TIMEOUT_SECONDS = 30


def fetch_json(path: str) -> dict:
    request = urllib.request.Request(BASE + path, headers={"User-Agent": "rgc-ui-lookup"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            body = response.read().decode("utf-8")
    except urllib.error.URLError as error:
        sys.exit(f"could not read {BASE + path}: {error}")
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        sys.exit(f"{BASE + path} did not return JSON: the address may have moved behind sign-in")


def entries(manifest: dict) -> list[dict]:
    components = [dict(entry, kind="component") for entry in manifest["components"]]
    hooks = [dict(entry, kind="hook") for entry in manifest["hooks"]]
    return components + hooks


def one_line(text: str | None) -> str:
    return " ".join((text or "").split())


def find(words: list[str]) -> None:
    manifest = fetch_json("/r/manifest.json")
    wanted = [part.lower() for word in words for part in word.split()]
    matches = []
    for entry in entries(manifest):
        haystack = " ".join(
            str(entry.get(key, "")) for key in ("name", "slug", "group", "summary", "description")
        ).lower()
        if all(word in haystack for word in wanted):
            matches.append(entry)
    if not matches:
        sys.exit(f"nothing in RGC UI {manifest['version']} matches: {' '.join(words)}")
    # Pack-bound copies (packs/report and the like) repeat a base component: list them last.
    matches.sort(key=lambda entry: (entry["group"].startswith("packs"), entry["group"], entry["name"]))
    print(f"RGC UI {manifest['version']}: {len(matches)} match(es). `show <slug>` prints a full record.\n")
    for entry in matches:
        summary = one_line(entry.get("summary") or entry.get("description"))[:110]
        print(f"{entry['slug']:<32} {entry['kind']:<9} {entry['importPath']:<34} {summary}")


def resolve(manifest: dict, wanted: str) -> dict:
    everything = entries(manifest)
    by_slug = [entry for entry in everything if entry["slug"] == wanted.lower()]
    if by_slug:
        return by_slug[0]
    by_name = [entry for entry in everything if entry["name"].lower() == wanted.lower()]
    if len(by_name) == 1:
        return by_name[0]
    if by_name:
        base = [entry for entry in by_name if not entry["group"].startswith("packs")]
        if len(base) == 1:
            return base[0]
        slugs = ", ".join(entry["slug"] for entry in by_name)
        sys.exit(f"several records are named {wanted}: {slugs}. Pass one of these slugs.")
    sys.exit(f"no component or hook named {wanted}. Try: rgc_ui.py find {wanted}")


def print_list(title: str, items: list | None) -> None:
    if items:
        print(f"\n{title}:")
        for item in items:
            print(f"  - {one_line(item if isinstance(item, str) else json.dumps(item))}")


def show(wanted: str, raw: bool) -> None:
    manifest = fetch_json("/r/manifest.json")
    entry = resolve(manifest, wanted)
    if entry["kind"] == "hook":
        # A hook's whole record is in the manifest itself.
        record = entry
    else:
        record = fetch_json(entry["jsonUrl"])
    if raw:
        print(json.dumps(record, indent=2))
        return

    print(f"{record['name']}  (RGC UI {manifest['version']}, {entry['kind']}, group {record.get('group')})")
    print(f"import {{ {record['name'].split('.')[0]} }} from \"{record['importPath']}\"")
    print(one_line(record.get("summary") or record.get("description")))
    if record.get("peerDependencies"):
        print(f"needs installed: {', '.join(record['peerDependencies'])}")
    if record.get("clientOnly"):
        print("client component: the file that uses it needs 'use client'")
    print_list("Use it when", record.get("whenToUse"))
    print_list("Do not use it when", record.get("whenNotToUse"))
    print_list("Common mistakes", record.get("commonMistakes"))

    parts = record.get("parts") or record.get("subcomponents") or []
    if parts:
        names = [part.get("name", str(part)) if isinstance(part, dict) else str(part) for part in parts]
        print(f"\nParts: {', '.join(names)}")

    props = record.get("props") or []
    if props:
        print("\nProps (the documented subset; --json has every inherited prop and callback):")
        for prop in props:
            required = "required" if prop.get("required") else "optional"
            default = f", default {prop['defaultValue']}" if prop.get("defaultValue") is not None else ""
            print(f"  {prop['name']}: {one_line(prop.get('type'))}  ({required}{default})")
            if prop.get("description"):
                print(f"      {one_line(prop['description'])[:200]}")

    callbacks = record.get("callbacks") or []
    if callbacks:
        names = [callback.get("name", "?") if isinstance(callback, dict) else str(callback) for callback in callbacks]
        print(f"\nCallbacks (read their signatures with --json): {', '.join(names)}")

    examples = record.get("examples") or []
    if examples:
        print(f"\nExample ({examples[0].get('title', 'usage')}):\n{examples[0].get('code', '')}")
    if record.get("tokensUsed"):
        print(f"\nTokens it paints with: {', '.join(record['tokensUsed'])}")


def tokens() -> None:
    record = fetch_json("/r/tokens.json")
    print(f"{record['library']} {record['version']}")
    print(f"\nThemes: {', '.join(theme['name'] for theme in record['themes'])}")
    print(f"Modes: {', '.join(record['modes'])}")
    print(f"Densities: {', '.join(record['densities'])}")
    print(f"Font pairings: {', '.join(record['fonts'])}")
    print(f"Style sets: {', '.join(record['styleSets'])}")
    paints = record.get("paints") or []
    names = [paint.get("name", str(paint)) if isinstance(paint, dict) else str(paint) for paint in paints]
    print(f"Paint packs: {', '.join(names)}")
    print(f"\nColour tokens (a theme owns these):\n  {' '.join(record['colorTokens'])}")
    print(f"\nGeometry tokens (a density owns these):\n  {' '.join(record['geometryTokens'])}")
    print("\nMotion:")
    for name, value in record["motion"].items():
        print(f"  {name}: {value}")
    print("\nTailwind theme variable -> token it reads:")
    for utility, token in record["utilityMap"].items():
        print(f"  {utility} -> {token}")


def main(arguments: list[str]) -> None:
    if not arguments or arguments[0] in ("-h", "--help"):
        print(__doc__)
        return
    command, rest = arguments[0], arguments[1:]
    if command == "find" and rest:
        find(rest)
    elif command == "show" and rest:
        show(rest[0], raw="--json" in rest[1:])
    elif command == "tokens":
        tokens()
    elif command == "version":
        print(fetch_json("/r/manifest.json")["version"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
