#!/usr/bin/env python3
"""PostToolUse hook for Edit/Write: flags code that breaks CLAUDE.md rules.

Exit code 2 sends stderr back to Claude so it fixes the file immediately.
Vendored registry folders are skipped for color checks only.
"""

import json
import re
import sys
from pathlib import Path

TS_RULES: list[tuple[str, str]] = [
    (r"@ts-ignore|@ts-expect-error", "No @ts-ignore / @ts-expect-error."),
    (r":\s*any\b|<any>|as\s+any\b|any\[\]", "No `any`; use a real type or `unknown` + type guard."),
    (r"\bnew\s+Date\(|\bDate\.now\(", "Use dayjs, not native Date."),
    (r"from\s+['\"](axios|lodash|moment|recharts|react-icons)", "Banned import (see CLAUDE.md)."),
    (r"fetch\(\s*['\"`]https?://", "No hardcoded API URLs; use the endpoints constants module."),
]
PY_RULES: list[tuple[str, str]] = [
    (r"#\s*type:\s*ignore", "No `# type: ignore`."),
    (r"^\s*(import|from)\s+(jwt|jose|passlib|bcrypt|requests|aiohttp|psycopg2|celery)\b", "Banned import (see CLAUDE.md)."),
    (r"datetime\.(utcnow|now)\(\s*\)", "Naive datetime; use the shared UTC date utility."),
    (r"\bcreate_all\(", "Never create_all() outside tests; write an Alembic migration."),
    (r"^\s*print\(", "Use structlog, not print()."),
]
DART_RULES: list[tuple[str, str]] = [
    (r"package:flutter/(material|cupertino)\.dart", "Import package:material_ui / cupertino_ui, not package:flutter/material.dart (deprecated)."),
    (r"\bColor\(0x[0-9A-Fa-f]{8}\)", "No hardcoded colors; use Theme.of(context) built from tokens.g.dart."),
    (r"^\s*print\(", "Use the logger, not print()."),
    (r"\bdynamic\b", "No `dynamic`; use real types."),
    (r"//\s*ignore:", "No `// ignore:` without an issue link; fix the lint."),
    (r"https?://[^'\"]*/api/v\d", "No hardcoded API URLs; use the generated client + env config."),
]
COLOR_RULE = (r"#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(", "Use oklch() for colors, not hex/rgb/hsl.")
COLOR_EXTS = {".css", ".tsx", ".ts", ".jsx"}
VENDORED = ("components/ui/", "components/animations/")


def check(path: Path, text: str) -> list[str]:
    rules: list[tuple[str, str]] = []
    is_test = "test" in path.name or "/tests/" in str(path)
    if path.suffix in {".ts", ".tsx"}:
        rules += TS_RULES
    if path.suffix == ".dart" and not path.name.endswith((".g.dart", ".freezed.dart")):
        rules += DART_RULES
    if path.suffix == ".py":
        rules += [r for r in PY_RULES if not (is_test and "create_all" in r[0])]
    if path.suffix in COLOR_EXTS and not any(v in str(path) for v in VENDORED):
        rules.append(COLOR_RULE)
    problems: list[str] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        for pattern, message in rules:
            if re.search(pattern, line):
                problems.append(f"{path}:{lineno}: {message}")
    return problems


def main() -> int:
    payload = json.load(sys.stdin)
    file_path = payload.get("tool_input", {}).get("file_path")
    if not file_path:
        return 0
    path = Path(file_path)
    if not path.is_file() or "node_modules" in path.parts:
        return 0
    problems = check(path, path.read_text(encoding="utf-8", errors="ignore"))
    if problems:
        print("CLAUDE.md rule violations — fix before continuing:\n" + "\n".join(problems[:20]), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
