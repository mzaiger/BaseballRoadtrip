#!/usr/bin/env python3
import argparse, json, yaml
from pathlib import Path
from route_engine import plan_trip
ROOT=Path(__file__).resolve().parents[1]
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--start-city")
    p.add_argument("--start-date")
    p.add_argument("--days",type=int)
    p.add_argument("--teams",type=int)
    p.add_argument("--schedule",default=str(ROOT/"data/schedule.json"))
    p.add_argument("--output",default=str(ROOT/"data/itinerary.json"))
    a=p.parse_args()
    cfg=yaml.safe_load((ROOT/"config/planner.yaml").read_text())
    pc=cfg["planner"]
    schedule=json.loads(Path(a.schedule).read_text())
    result=plan_trip(schedule["games"],a.start_city or pc["default_start_city"],
        a.start_date or pc["default_start_date"],a.days or pc["default_days"],
        a.teams or pc["default_teams"],cfg.get("required_teams",[]),
        pc.get("max_daily_drive_hours",9),pc.get("max_detour_minutes",150))
    Path(a.output).parent.mkdir(parents=True,exist_ok=True)
    Path(a.output).write_text(json.dumps(result,indent=2))
    print(f"Wrote {a.output}")
if __name__=="__main__": main()
