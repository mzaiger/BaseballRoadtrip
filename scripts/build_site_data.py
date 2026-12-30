#!/usr/bin/env python3
"""Create team/stadium lookup JSON from normalized ESPN schedule."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
schedule = json.loads((ROOT / "data/schedule.json").read_text())
teams, venues = {}, {}
for game in schedule.get("games", []):
    for side in ("home", "away"):
        t = game.get(side) or {}
        if t.get("id"):
            teams[t["id"]] = t
    v = game.get("venue") or {}
    key = (v.get("name"), v.get("city"), v.get("state"))
    if any(key):
        venues["|".join(str(x or "") for x in key)] = v
(ROOT / "data/teams.json").write_text(json.dumps(list(teams.values()), indent=2))
(ROOT / "data/stadiums.json").write_text(json.dumps(list(venues.values()), indent=2))
print(f"Built {len(teams)} teams and {len(venues)} venues")
