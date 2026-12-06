"""Convert the two bundled Cricsheet scorebooks into Pocket Pulse replay data."""
import json
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
TEAMS = {"Mumbai Indians": "mi", "Royal Challengers Bengaluru": "rcb"}
NAMES = {
    "V Kohli":"Virat Kohli", "JJ Bumrah":"Jasprit Bumrah", "HH Pandya":"Hardik Pandya",
    "KH Pandya":"Krunal Pandya", "RG Sharma":"Rohit Sharma", "B Kumar":"Bhuvneshwar Kumar",
    "SA Yadav":"Suryakumar Yadav", "RD Rickelton":"Ryan Rickelton", "PD Salt":"Phil Salt",
    "RM Patidar":"Rajat Patidar", "TH David":"Tim David", "JM Sharma":"Jitesh Sharma",
    "R Shepherd":"Romario Shepherd", "D Padikkal":"Devdutt Padikkal", "JA Duffy":"Jacob Duffy",
    "M Markande":"Mayank Markande", "SE Rutherford":"Sherfane Rutherford", "MJ Santner":"Mitchell Santner",
    "SN Thakur":"Shardul Thakur", "TA Boult":"Trent Boult", "WG Jacks":"Will Jacks",
    "RA Bawa":"Raj Bawa", "C Bosch":"Corbin Bosch", "DL Chahar":"Deepak Chahar",
    "AM Ghazanfar":"Allah Ghazanfar", "JG Bethell":"Jacob Bethell", "JR Hazlewood":"Josh Hazlewood",
}
EXTRAS = {"wides":"wide", "noballs":"no-ball", "legbyes":"leg bye", "byes":"bye"}

def convert(source_id):
    source = json.loads((DATA/"source"/f"{source_id}.json").read_text())
    info = source["info"]
    number = info["event"]["match_number"]
    events = []
    teams = [dict(id=TEAMS[name], short=TEAMS[name].upper(), name=name,
                  players=[NAMES.get(p,p) for p in info["players"][name]]) for name in info["teams"]]
    for innings, entry in enumerate(source["innings"],1):
        score = wickets = legal_balls = 0
        totals = defaultdict(int)
        target = entry.get("target", {}).get("runs")
        for over in entry["overs"]:
            for delivery in over["deliveries"]:
                extras = delivery.get("extras", {})
                illegal = bool(extras.keys() & {"wides","noballs"})
                batter = NAMES.get(delivery["batter"],delivery["batter"])
                bowler = NAMES.get(delivery["bowler"],delivery["bowler"])
                runs = delivery["runs"]["batter"]
                dismissal = next(iter(delivery.get("wickets", [])),None)
                wicket_type = dismissal["kind"] if dismissal else None
                wicket = bool(dismissal and wicket_type != "retired hurt")
                before = totals[batter]
                totals[batter] += runs
                milestone = next((m for m in [100,50] if before < m <= totals[batter]),None)
                score += delivery["runs"]["total"]
                legal_balls += not illegal
                wickets += wicket
                descriptions = []
                if runs:
                    descriptions.append(f"{batter} scores {runs}{' runs' if runs != 1 else ' run'}.")
                for kind, count in extras.items():
                    label = EXTRAS.get(kind,kind)
                    descriptions.append(f"{count} {label}{'s' if count > 1 else ''}.")
                if dismissal:
                    out = dismissal["player_out"]
                    descriptions.append(f"{NAMES.get(out,out)}: {wicket_type}.")
                if milestone:
                    descriptions.append(f"{batter} reaches {milestone}.")
                needed = max(0,target-score) if target is not None else None
                balls_left = 120 - legal_balls
                rate = round(needed*6/balls_left,2) if needed is not None and balls_left else None
                label = delivery["actual_delivery"]
                events.append(dict(ballIndex=len(events),innings=innings,team=TEAMS[entry["team"]],
                    over=over["over"],ball=int(label.split(".")[1]),legalBalls=legal_balls,isLegal=not illegal,
                    batter=batter,bowler=bowler,runs=runs,extras=delivery["runs"]["extras"],extrasType=next(iter(extras),None),
                    wicket=wicket,wicketType=wicket_type,score=score,wickets=wickets,target=target,requiredRate=rate,
                    milestone=milestone,text=" ".join(descriptions) or f"{batter} plays a dot ball."))
    result = info["outcome"]
    unit, margin = next(iter(result["by"].items()))
    return dict(id=str(number),number=number,date=info["dates"][0],venue=info["venue"],teams=teams,events=events,
        result=f"{result['winner']} won by {margin} {unit}",source="Cricsheet")

for source_id in ["1527693","1529297"]:
    match=convert(source_id)
    path=DATA / ("match.json" if match["number"] == 54 else "match-20.json")
    path.write_text(json.dumps(match,ensure_ascii=False,indent=2)+"\n")
