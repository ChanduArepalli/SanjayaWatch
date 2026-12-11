#!/usr/bin/env python3
"""PreToolUse hook for Bash: blocks commands that break CLAUDE.md rules.

Exit code 2 blocks the command and sends stderr back to Claude as feedback.
"""

import json
import re
import sys

RULES: list[tuple[str, str]] = [
    (r"(^|[\s;&|(])(npm|npx|yarn|pnpm)\s", "Use bun / bunx, never npm, npx, yarn or pnpm."),
    (r"(^|[\s;&|(])(pip|pip3)\s+install", "Use `uv add` / `uv sync`, never pip install."),
    (r"(^|[\s;&|(])(poetry|pipenv)\s", "Use uv, never poetry or pipenv."),
    (r"(uv\s+add|bun\s+add)\s+.*\b(pyjwt|python-jose|jsonwebtoken|passlib|bcrypt|requests|aiohttp|psycopg2|celery|axios|node-fetch|moment|lodash|recharts|chart\.js|apexcharts|highcharts|@mui/|@chakra-ui/|antd|@mantine/|react-icons|@fortawesome/|lottie-web|ag-grid)\b",
     "That dependency is on the banned list in CLAUDE.md. Use the listed replacement."),
    (r"git\s+push\s+.*(--force|-f\b)", "Force-push is not allowed. Ask the user."),
    (r"git\s+reset\s+--hard", "Destructive git command — ask the user first."),
    (r"rm\s+-[a-zA-Z]*r[a-zA-Z]*f|rm\s+-[a-zA-Z]*f[a-zA-Z]*r", "rm -rf requires explicit user approval."),
    (r"\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE)\b", "Destructive SQL requires explicit approval and a backup first."),
    (r"(bun\s+run\s+dev|next\s+dev|uvicorn\s+.*--reload|fastapi\s+dev)", "Dev servers are already running elsewhere; do not start them."),
    (r"(cat|less|head|tail|more)\s+[^|;&]*\.env(\.|\s|$)", "Do not print .env files; refer to file + field name only."),
]


def main() -> int:
    payload = json.load(sys.stdin)
    command = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, message in RULES:
        if re.search(pattern, command, flags=re.IGNORECASE):
            print(f"Blocked by .claude/hooks/guard_bash.py: {message}", file=sys.stderr)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
