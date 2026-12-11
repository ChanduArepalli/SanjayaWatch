"""Print the OpenAPI schema: `python -m sanjayawatch.openapi > openapi.json`.

The web app generates its API types from this file (`bun run generate:api`).
"""

import json
import sys

from sanjayawatch.main import create_app

if __name__ == "__main__":
    json.dump(create_app().openapi(), sys.stdout, indent=2, sort_keys=True)
    sys.stdout.write("\n")
