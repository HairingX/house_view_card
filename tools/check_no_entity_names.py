"""Fail when the card's code names an entity or looks one up by itself.

Every entity the card uses comes from the YAML. This check reads the card's JavaScript and reports any string that is an
entity id (``sensor.x``), and any lookup that finds entities without the YAML: by translation key, by integration, or by the
end or start of an entity id. Run it from the repository root: ``python3 tools/check_no_entity_names.py``.
"""

import re
import sys
from pathlib import Path

DOMAINS = (
    "alarm_control_panel|automation|binary_sensor|button|camera|climate|cover|device_tracker|event|fan|humidifier|image|"
    "input_boolean|input_button|input_datetime|input_number|input_select|lawn_mower|light|lock|media_player|number|person|"
    "scene|script|select|sensor|siren|switch|update|vacuum|valve|water_heater|weather"
)
RULES = [
    ("names an entity", re.compile(rf"""['"`]({DOMAINS})\.[a-z0-9_]+['"`]""")),
    ("looks up by translation key", re.compile(r"translation_key\s*===")),
    ("looks up by integration", re.compile(r"\.platform\s*===")),
    ("looks up by the end of an id", re.compile(r"(?:id|entity_id|x|k)\.endsWith\(")),
    ("builds an id from a prefix or suffix", re.compile(r"`(?:\$\{[^}]+\}|[a-z_]+)\.\$\{[^}]*(?:prefix|pre|P)\b")),
]


def main() -> int:
    """Report every finding and return 1 when there is one."""
    found = 0
    for path in sorted(Path("dist").glob("*.js")):
        for no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if line.lstrip().startswith("//"):
                continue
            for why, rx in RULES:
                if rx.search(line):
                    found += 1
                    print(f"{path}:{no}: {why}: {line.strip()[:140]}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
