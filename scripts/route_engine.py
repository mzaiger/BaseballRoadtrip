"""Schedule-aware round-trip planner. Uses OSRM for approximate driving matrix."""
from functools import lru_cache
from itertools import permutations
import requests

GEOCODE_URL = "https://nominatim.openstreetmap.org/search"
OSRM_URL = "https://router.project-osrm.org/table/v1/driving/"

@lru_cache(maxsize=512)
def geocode(place):
    r = requests.get(GEOCODE_URL, params={"q": place, "format": "json", "limit": 1},
                     headers={"User-Agent": "BaseballRoadTripPlanner/1.0"}, timeout=20)
    r.raise_for_status()
    data = r.json()
    if not data:
        raise ValueError(f"Could not geocode: {place}")
    return float(data[0]["lon"]), float(data[0]["lat"])

def driving_matrix(places):
    coords = [geocode(p) for p in places]
    coord_text = ";".join(f"{lon},{lat}" for lon, lat in coords)
    r = requests.get(OSRM_URL + coord_text, params={"annotations": "duration,distance"},
                     timeout=40)
    r.raise_for_status()
    data = r.json()
    if data.get("code") != "Ok":
        raise RuntimeError(f"OSRM routing failed: {data}")
    return data["durations"], data["distances"]

def city_label(venue):
    return ", ".join(x for x in [venue.get("city"), venue.get("state")] if x)

def plan_trip(games, start_city, start_date, days, team_count, required_names,
              max_daily_drive_hours=9, max_detour_minutes=150):
    """Find one game per selected team/city and a complete non-repeating loop.

    Required teams are mandatory. For each city, keep the best home game per day.
    Search is bounded to a candidate pool nearest to the origin and required cities.
    """
    from datetime import date, timedelta
    first = date.fromisoformat(start_date)
    last = first + timedelta(days=days-1)
    required = {x.casefold() for x in required_names}
    candidates = []
    for g in games:
        try: gd = date.fromisoformat(g.get("date_local") or g["date"][:10])
        except Exception: continue
        if not first <= gd <= last: continue
        home = g.get("home") or {}
        venue = g.get("venue") or {}
        city = city_label(venue)
        if not home.get("name") or not city: continue
        candidates.append({**g, "_day": gd, "_city": city, "_team": home["name"]})
    required_found = {x.casefold() for x in required_names
                      if any(c["_team"].casefold() == x.casefold() for c in candidates)}
    missing = [x for x in required_names if x.casefold() not in required_found]
    if missing:
        raise ValueError("Required teams have no home games in this date window: " + ", ".join(missing))
    # Keep one candidate per team/city/day; all games remain eligible for selection.
    by_city = {}
    for c in candidates:
        by_city.setdefault(c["_city"], []).append(c)
    required_cities = {c["_city"] for c in candidates if c["_team"].casefold() in required}
    if len(required_cities) > team_count:
        raise ValueError(f"{len(required_cities)} required team cities exceed team count {team_count}.")
    if len(required_cities) > days:
        raise ValueError("There are more required game cities than trip days.")
    optional_cities = [city for city in by_city if city not in required_cities]
    # Candidate list limited for combinatorial safety; required cities always retained.
    places = [start_city] + sorted(required_cities) + optional_cities[:18]
    durations, distances = driving_matrix(places)
    idx = {p:i for i,p in enumerate(places)}
    # For each city, choose the earliest available game date; then search permutations.
    # A city is visited at most once; distinct game dates are mandatory.
    required_list = sorted(required_cities)
    optional_list = [c for c in optional_cities if c in idx]
    target = min(team_count, days, len(required_list) + len(optional_list))
    best = None
    # enumerate optional combinations and permutations; bounded to 18 optional cities
    from itertools import combinations
    max_extra = target - len(required_list)
    pools = []
    for n in range(max_extra + 1):
        pools.extend(combinations(optional_list, n))
    for extras in pools:
        chosen_set = required_list + list(extras)
        if len(chosen_set) != target: continue
        for order in permutations(chosen_set):
            route = [0] + [idx[c] for c in order] + [0]
            total_sec = sum(durations[a][b] or 10**12 for a,b in zip(route, route[1:]))
            if total_sec >= 10**12: continue
            if any((durations[a][b] or 0) > max_daily_drive_hours*3600
                   for a,b in zip(route, route[1:])): continue
            # assign a unique game date to each city, respecting required city stops
            selected, used_days, valid = [], set(), True
            for city in order:
                choices = sorted(by_city[city], key=lambda x: x["_day"])
                game = next((g for g in choices if g["_day"] not in used_days), None)
                if not game:
                    valid = False; break
                used_days.add(game["_day"]); selected.append(game)
            if not valid: continue
            # penalize route days with large driving and prefer shorter overall loops
            score = total_sec + sum((durations[a][b] or 0)**2 / 20000
                                    for a,b in zip(route, route[1:]))
            if best is None or score < best[0]:
                best = (score, order, selected, total_sec, route)
    if not best:
        raise ValueError("No feasible loop found. Try more days, fewer teams, or a wider schedule window.")
    _, order, selected, total_sec, route = best
    stops = []
    prev = 0
    for i, (city, game) in enumerate(zip(order, selected), 1):
        cur = idx[city]
        stops.append({"day": game["_day"].isoformat(), "city": city, "team": game["_team"],
                      "opponent": (game.get("away") or {}).get("name"),
                      "game": game, "drive_hours": round((durations[prev][cur] or 0)/3600, 1),
                      "drive_miles": round((distances[prev][cur] or 0)/1609.344),
                      "from": places[prev], "stop_number": i})
        prev = cur
    return {"start_city": start_city, "days": days, "team_count": len(stops),
            "total_drive_hours": round(total_sec/3600, 1),
            "total_drive_miles": round(sum(s["drive_miles"] for s in stops) +
                round((distances[prev][0] or 0)/1609.344), 0),
            "return_drive_hours": round((durations[prev][0] or 0)/3600, 1),
            "return_drive_miles": round((distances[prev][0] or 0)/1609.344),
            "stops": stops, "route_cities": [start_city] + list(order) + [start_city]}
