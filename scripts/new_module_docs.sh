#!/usr/bin/env bash
# Scaffold docs for a module from docs/modules/_template.
# Usage: scripts/new_module_docs.sh <module-name> [Display Name]
set -euo pipefail

module="${1:-}"
if [[ ! "$module" =~ ^[a-z][a-z0-9-]*$ ]]; then
  echo "Usage: $0 <module-name in kebab-case> [Display Name]" >&2
  exit 1
fi
display="${2:-$(echo "$module" | awk -F- '{for(i=1;i<=NF;i++){$i=toupper(substr($i,1,1)) substr($i,2)}; print}' OFS=' ')}"

root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/docs/modules/_template"
dst="$root/docs/modules/$module"

if [[ -e "$dst" ]]; then
  echo "docs/modules/$module already exists — not overwriting." >&2
  exit 1
fi

mkdir -p "$dst/changes"
today="$(date +%Y-%m-%d)"
for f in README.md CHANGELOG.md; do
  sed -e "s/{module}/$module/g" -e "s/{Module}/$display/g" -e "s/YYYY-MM-DD/$today/g" \
    "$src/$f" > "$dst/$f"
done
touch "$dst/changes/.gitkeep"

echo "Created docs/modules/$module (README.md, CHANGELOG.md, changes/)."
echo "Next: add a row for '$module' to docs/README.md."
