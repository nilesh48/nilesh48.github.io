"""The only doorway the website uses: JSON text in, JSON text out."""

import json

from .errors import InputError
from .report import build


def run_json(text):
    try:
        raw = json.loads(text)
        result = build(raw)
    except json.JSONDecodeError:
        result = {"ok": False, "kind": "input", "code": "json", "message": "The input could not be read.", "rule": None}
    except InputError as err:
        result = {"ok": False, "kind": err.kind, "code": err.code, "message": err.message, "rule": getattr(err, "rule", None)}
    return json.dumps(result, separators=(",", ":"))
