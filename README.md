# Baseball Road Trip Planner

A standalone MLB road-trip planner with an ESPN schedule pipeline, YAML configuration, JSON data, route optimization, StubHub searches, and Google Maps links.

## Features
- Pulls MLB scoreboard data from ESPN's public site API for a configurable season/date range.
- Builds `data/schedule.json` and `data/teams.json`, including team logos and venue details.
- Prioritizes required teams, fills remaining slots with nearby home-game cities, and plans a round trip.
- Avoids repeating stadium cities and scores complete loops rather than choosing each next stop greedily.
- Uses OSRM's public routing service for driving distance/time estimates (replace with a hosted provider for production).
- Creates StubHub search links from team + game date.
- Builds Google Maps directions links in visit order.
- Runs on GitHub Actions; no database required.

## Quick start
```bash
python -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/fetch_schedule.py --start 2027-03-25 --end 2027-04-20
python scripts/build_site_data.py
```
Open `index.html` in a browser or publish the repository with GitHub Pages.

## Configure
Edit `config/planner.yaml`. The required-team defaults carry forward the earlier baseball-trip shortlist: Cubs, Guardians, Mets, Red Sox, Phillies, Orioles, Nationals, and Reds. Remove or change these entries as desired.

The planner needs a start date in addition to start city, trip length, and team count because it must find games that actually occur during the trip. The UI exposes all four.

## Data source notes
- ESPN scoreboard endpoint: `https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard?dates=YYYYMMDD`
- ESPN's public endpoint is unofficial and may change. The fetcher retries and logs failed dates.
- Driving estimates use OSRM's public demo server and are approximate. Use a commercial routing provider / self-hosted OSRM for dependable production use.
- StubHub links are search links, not guaranteed event-specific inventory links. The app labels them as searches.
- Google Maps links open a multi-stop driving route.

## Route model
The planner enumerates feasible ordered stop sequences from required cities and optional nearby game cities, then scores the full loop (including return to origin). Required teams are mandatory. Each selected city must have a scheduled home game on a distinct trip day. Cities are never repeated as game stops. Intermediate game cities are eligible when they are reasonably close to the current route corridor. If the full required set cannot fit the requested days/team count/schedule, the app reports the constraint conflict instead of silently dropping required teams.
