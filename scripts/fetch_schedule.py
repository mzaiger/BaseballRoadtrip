#!/usr/bin/env python3
"""Fetch ESPN MLB scoreboard JSON over a date range and normalize games."""
import argparse, json, time
from datetime import date, timedelta, datetime, timezone
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "schedule.json"
BASE = "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard"

def dates_between(start, end):
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)

def first_logo(team):
    logos = team.get("logos") or []
    return (logos[0].get("href") if logos else None) or team.get("logo")

def fetch_day(session, day):
    response = session.get(BASE, params={"dates": day.strftime("%Y%m%d")}, timeout=25)
    response.raise_for_status()
    payload = response.json()
    games = []
    for event in payload.get("events", []):
        season_type = (event.get("season") or {}).get("type")
        if season_type == 3:  # keep spring training (1) and regular season (2); skip playoffs (3)
            continue
        comp = (event.get("competitions") or [{}])[0]
        competitors = comp.get("competitors") or []
        home = next((x for x in competitors if x.get("homeAway") == "home"), None)
        away = next((x for x in competitors if x.get("homeAway") == "away"), None)
        if not home or not away:
            continue
        ht, at = home.get("team", {}), away.get("team", {})
        venue = comp.get("venue") or {}
        address = venue.get("address") or {}
        games.append({
            "id": event.get("id"),
            "date": event.get("date"),
            "date_local": day.isoformat(),
            "name": event.get("name"),
            "status": ((event.get("status") or {}).get("type") or {}).get("description"),
            "season_type": season_type,
            "status_detail": ((event.get("status") or {}).get("type") or {}).get("detail"),
            "home": {"id": ht.get("id"), "name": ht.get("displayName") or ht.get("name"),
                     "abbreviation": ht.get("abbreviation"), "logo": first_logo(ht)},
            "away": {"id": at.get("id"), "name": at.get("displayName") or at.get("name"),
                     "abbreviation": at.get("abbreviation"), "logo": first_logo(at)},
            "venue": {"name": venue.get("fullName") or venue.get("name"),
                      "city": address.get("city"), "state": address.get("state"),
                      "country": address.get("country"), "address": address.get("line1")},
            "espn_url": next((l.get("href") for l in event.get("links", [])
                              if l.get("rel") and "summary" in l["rel"]), None),
        })
    return games

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--start", required=True, help="YYYY-MM-DD")
    p.add_argument("--end", required=True, help="YYYY-MM-DD")
    args = p.parse_args()
    start, end = date.fromisoformat(args.start), date.fromisoformat(args.end)
    if end < start:
        p.error("--end must be on or after --start")
    session = requests.Session()
    session.headers.update({"User-Agent": "BaseballRoadTripPlanner/1.0"})
    all_games, failures = [], []
    for day in dates_between(start, end):
        try:
            all_games.extend(fetch_day(session, day))
            print(f"{day}: fetched")
        except Exception as exc:
            failures.append({"date": day.isoformat(), "error": str(exc)})
            print(f"{day}: ERROR {exc}")
        time.sleep(0.15)
    if not all_games or len(failures) > 10:
        print("Schedule missing or incomplete; keeping the old file")
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {"source": "ESPN site API", "generated_at": datetime.now(timezone.utc).isoformat(),
               "range": {"start": start.isoformat(), "end": end.isoformat()},
               "games": all_games, "failures": failures}
    OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(all_games)} games to {OUT}; failures: {len(failures)}")

if __name__ == "__main__":
    main()
