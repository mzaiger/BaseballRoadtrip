let schedule = null;
const $ = id => document.getElementById(id);
$("scheduleFile").addEventListener("change", async e => {
  const f=e.target.files[0]; if(!f)return;
  schedule=JSON.parse(await f.text()); alert(`Loaded ${schedule.games?.length||0} games. Run the Python route planner to generate an itinerary.`);
});
$("planBtn").addEventListener("click",()=>{
  const file=document.createElement("input");file.type="file";file.accept=".json";
  file.onchange=async()=>{const f=file.files[0];if(!f)return;const data=JSON.parse(await f.text());render(data)};
  file.click();
});
function render(data){
  const root=$("results"), stops=data.stops||[];
  const cities=data.route_cities||[];
  const origin=encodeURIComponent(cities[0]||data.start_city||"");
  const destination=encodeURIComponent(cities[cities.length-1]||data.start_city||"");
  const waypoints=encodeURIComponent(cities.slice(1,-1).join("|"));
  root.innerHTML=`<div class="summary"><div class="metric"><strong>${data.team_count||stops.length}</strong><span>Ballparks</span></div><div class="metric"><strong>${data.total_drive_miles||0}</strong><span>Approx. miles</span></div><div class="metric"><strong>${data.total_drive_hours||0}h</strong><span>Driving time</span></div><div class="metric"><strong>${data.days||0}</strong><span>Trip days</span></div><div class="metric"><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin}&destination=${destination}&waypoints=${waypoints}">Open Google Maps ↗</a></div></div>`;
  stops.forEach(s=>{
    const g=s.game||{}, date=s.day||"", home=g.home||{}, away=g.away||{}, venue=g.venue||{};
    const q=encodeURIComponent(`${home.name||s.team} ${date} baseball tickets`);
    const el=document.createElement("article");el.className="stop";
    el.innerHTML=`<div class="number">${s.stop_number}</div><div><h3>${s.team}</h3><p>${s.city} · ${date} · ${away.name||s.opponent||"Opponent TBA"}</p><p>${venue.name||"Stadium"} · ${s.drive_hours} hours / ${s.drive_miles} miles from previous stop</p></div><div class="links"><a target="_blank" rel="noopener" href="https://www.stubhub.com/search/?q=${q}">Find tickets ↗</a>${g.espn_url?`<a target="_blank" rel="noopener" href="${g.espn_url}">ESPN game ↗</a>`:""}</div>`;
    root.appendChild(el);
  });
  const back=document.createElement("p");back.className="hint";back.textContent=`Return leg: ${data.return_drive_hours||0} hours · ${data.return_drive_miles||0} miles to ${data.start_city}`;root.appendChild(back);
}
