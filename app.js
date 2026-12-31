// lat, lon, city
const PARKS={"Arizona Diamondbacks":[33.45,-112.07,"Phoenix, AZ"],"Athletics":[38.58,-121.51,"Sacramento, CA"],"Atlanta Braves":[33.89,-84.47,"Atlanta, GA"],"Baltimore Orioles":[39.28,-76.62,"Baltimore, MD"],"Boston Red Sox":[42.35,-71.1,"Boston, MA"],"Chicago Cubs":[41.95,-87.66,"Chicago, IL"],"Chicago White Sox":[41.83,-87.63,"Chicago, IL"],"Cincinnati Reds":[39.1,-84.51,"Cincinnati, OH"],"Cleveland Guardians":[41.5,-81.69,"Cleveland, OH"],"Colorado Rockies":[39.76,-104.99,"Denver, CO"],"Detroit Tigers":[42.34,-83.05,"Detroit, MI"],"Houston Astros":[29.76,-95.36,"Houston, TX"],"Kansas City Royals":[39.05,-94.48,"Kansas City, MO"],"Los Angeles Angels":[33.8,-117.88,"Anaheim, CA"],"Los Angeles Dodgers":[34.07,-118.24,"Los Angeles, CA"],"Miami Marlins":[25.78,-80.22,"Miami, FL"],"Milwaukee Brewers":[43.03,-87.97,"Milwaukee, WI"],"Minnesota Twins":[44.98,-93.28,"Minneapolis, MN"],"New York Mets":[40.76,-73.85,"Queens, NY"],"New York Yankees":[40.83,-73.93,"Bronx, NY"],"Philadelphia Phillies":[39.91,-75.17,"Philadelphia, PA"],"Pittsburgh Pirates":[40.45,-80.01,"Pittsburgh, PA"],"San Diego Padres":[32.71,-117.16,"San Diego, CA"],"San Francisco Giants":[37.78,-122.39,"San Francisco, CA"],"Seattle Mariners":[47.59,-122.33,"Seattle, WA"],"St. Louis Cardinals":[38.62,-90.19,"St. Louis, MO"],"Tampa Bay Rays":[27.77,-82.65,"St. Petersburg, FL"],"Texas Rangers":[32.75,-97.08,"Arlington, TX"],"Toronto Blue Jays":[43.64,-79.39,"Toronto, ON"],"Washington Nationals":[38.87,-77.01,"Washington, DC"]};
// Spring Training home parks (lat, lon, city)
const ST_PARKS={"Arizona Diamondbacks":[33.545,-111.886,"Scottsdale, AZ"],"Athletics":[33.431,-111.832,"Mesa, AZ"],"Atlanta Braves":[27.043,-82.341,"North Port, FL"],"Baltimore Orioles":[27.348,-82.518,"Sarasota, FL"],"Boston Red Sox":[26.539,-81.763,"Fort Myers, FL"],"Chicago Cubs":[33.432,-111.882,"Mesa, AZ"],"Chicago White Sox":[33.514,-112.296,"Phoenix, AZ"],"Cincinnati Reds":[33.428,-112.392,"Goodyear, AZ"],"Cleveland Guardians":[33.428,-112.392,"Goodyear, AZ"],"Colorado Rockies":[33.545,-111.886,"Scottsdale, AZ"],"Detroit Tigers":[28.075,-81.951,"Lakeland, FL"],"Houston Astros":[26.743,-80.107,"West Palm Beach, FL"],"Kansas City Royals":[33.631,-112.382,"Surprise, AZ"],"Los Angeles Angels":[33.401,-111.950,"Tempe, AZ"],"Los Angeles Dodgers":[33.514,-112.296,"Phoenix, AZ"],"Miami Marlins":[26.892,-80.116,"Jupiter, FL"],"Milwaukee Brewers":[33.512,-112.174,"Phoenix, AZ"],"Minnesota Twins":[26.539,-81.842,"Fort Myers, FL"],"New York Mets":[27.326,-80.405,"Port St. Lucie, FL"],"New York Yankees":[27.980,-82.507,"Tampa, FL"],"Philadelphia Phillies":[27.971,-82.732,"Clearwater, FL"],"Pittsburgh Pirates":[27.486,-82.570,"Bradenton, FL"],"San Diego Padres":[33.631,-112.233,"Peoria, AZ"],"San Francisco Giants":[33.489,-111.920,"Scottsdale, AZ"],"Seattle Mariners":[33.631,-112.233,"Peoria, AZ"],"St. Louis Cardinals":[26.892,-80.116,"Jupiter, FL"],"Tampa Bay Rays":[26.999,-82.182,"Port Charlotte, FL"],"Texas Rangers":[33.631,-112.382,"Surprise, AZ"],"Toronto Blue Jays":[28.004,-82.787,"Dunedin, FL"],"Washington Nationals":[26.743,-80.107,"West Palm Beach, FL"]};
const getPark=(team,g)=>g?.season_type===1&&ST_PARKS[team]?ST_PARKS[team]:PARKS[team];
const miles=(a,b)=>{const r=Math.PI/180;return 7918*1.2*Math.asin(Math.sqrt(Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2))};
const hrs=(a,b)=>miles(a,b)/60, need=h=>Math.max(1,Math.ceil(h/9)), dayNo=s=>Date.parse(s)/864e5;

function prepare(data,today){
  const all=data.games.filter(g=>PARKS[g.home.name]), venues={};
  all.filter(g=>g.season_type!==1).forEach(g=>{const v=venues[g.home.name]??={};v[g.venue.name]=(v[g.venue.name]||0)+1});
  const home=all.filter(g=>{
    if(/Postponed|Canceled/.test(g.status))return false;
    if(g.season_type===1)return true;
    const v=venues[g.home.name];
    return v&&v[g.venue.name]===Math.max(...Object.values(v));
  });
  let use=home.filter(g=>dayNo(g.date_local)>=today);const sample=!use.length;if(sample)use=home;
  const byTeam={};use.forEach(g=>(byTeam[g.home.name]??=[]).push({d:dayNo(g.date_local),g}));
  Object.values(byTeam).forEach(a=>a.sort((x,y)=>x.d-y.d));
  return{byTeam,sample,first:sample?0:today};
}

// Beam search: builds the route and the game dates together
function plan({byTeam,first},S,days,count,req,from){
  if(req.some(t=>!byTeam[t]))return null;
  const teams=Object.keys(byTeam),N=Math.max(count,req.length);
  let beam=[{at:S,d:null,depart:null,drive:0,mask:0,r:0,path:[]}],best=null;
  for(let n=1;n<=N;n++){
    const next=new Map();
    for(const s of beam)teams.forEach((t,i)=>{
      if(s.mask&1<<i)return;
      const isReq=req.includes(t);
      // optional stops need a spare slot and a city not already on the trip
      if(!isReq&&(N-s.path.length<=req.length-s.r))return;
      const startGames=s.d===null?byTeam[t]:byTeam[t].filter(x=>x.d>=s.d+need(hrs(s.at,getPark(t,x.g))));
      const games=s.d===null?startGames:startGames.slice(0,1);
      for(const{d,g}of games){
        const p=getPark(t,g);
        if(!isReq&&[...req.map(o=>getPark(o,null)),...s.path.map(x=>getPark(x.team,x.g))].some(op=>miles(op,p)<37))continue;
        const h=hrs(s.at,p),back=hrs(p,S);
        const depart=from??s.depart??d-need(h)+1;
        if(depart<first||s.d===null&&d<depart+need(h)-1||d-depart+1+Math.max(N-n,need(back))>days)continue;
        const x={at:p,last:t,d,depart,drive:s.drive+h,mask:s.mask|1<<i,r:s.r+isReq,path:[...s.path,{team:t,g,d}]};
        x.score=x.drive+back/2+(d-depart)*3-x.r*25;
        const key=x.mask+t+depart,old=next.get(key);
        if(!old||d<old.d||d===old.d&&x.drive<old.drive)next.set(key,x);
      }
    });
    beam=[...next.values()].sort((a,b)=>a.score-b.score).slice(0,3000);
  }
  for(const s of beam){const total=s.drive+hrs(s.at,S);if(s.r===req.length&&(!best||total<best.total))best={...s,total}}
  return best;
}
if(typeof module!=="undefined")module.exports={prepare,plan};

if(typeof document!=="undefined"){
const $=id=>document.getElementById(id),nick=t=>t.replace(/^(Chicago|New York|Los Angeles|San Francisco|San Diego|St\. Louis|Kansas City|Tampa Bay|\S+) /,"");
const iso=d=>new Date(d*864e5).toISOString().slice(0,10);
const date=d=>new Date(d*864e5).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const ready=fetch("data/schedule.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw 0;return r.json()});

// Cookie helpers (365-day expiration, SameSite=Lax)
const COOKIE_KEY="mlb_roadtrip_last_run";
const setCookie=(name,val,days=365)=>{
  const exp=new Date(Date.now()+days*864e5).toUTCString();
  document.cookie=`${name}=${encodeURIComponent(JSON.stringify(val))};expires=${exp};path=/;SameSite=Lax`;
};
const getCookie=name=>{
  const m=document.cookie.match(new RegExp("(?:^|; )"+name.replace(/([.$?*|{}()[\]\\/+^])/g,"\\$1")+"=([^;]*)"));
  if(!m)return null;
  try{return JSON.parse(decodeURIComponent(m[1]))}catch{return null}
};

const chips=logos=>$("teams").innerHTML=Object.keys(PARKS).map(t=>`<label><input type="checkbox" value="${t}" autocomplete="off"><span>${logos[t]?`<img src="${logos[t]}" alt="">`:""}${nick(t)}</span></label>`).join("");
chips({});
function picked(){return[...document.querySelectorAll("#teams input:checked")].map(i=>i.value)}

const esc=s=>s.replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
// StubHub search URL for the game's day (dates run from that day to the next):
// https://www.stubhub.com/secure/search?from=0&q=Kansas+City+Royals&to=1813035599999&dates=4%2C2027-06-13%2C2027-06-14
const stubhub=s=>{const day=iso(s.d),next=iso(s.d+1),to=new Date(`${next}T23:59:59.999`).getTime(),q=encodeURIComponent(s.team).replace(/%20/g,"+"),dates=encodeURIComponent(`4,${day},${next}`);return`https://www.stubhub.com/secure/search?from=0&q=${q}&to=${to}&dates=${dates}`};
const icon=(url,site,label,text)=>`<a class="ico" target="_blank" rel="noopener" href="${esc(url)}" title="${esc(label)}" aria-label="${esc(label)}"><img src="https://www.google.com/s2/favicons?domain=${site}&sz=64" alt=""><span>${esc(text)}</span> ↗</a>`;
async function find(q){
  const get=async name=>((await(await fetch("https://geocoding-api.open-meteo.com/v1/search?"+new URLSearchParams({name,count:100}),{signal:AbortSignal.timeout(8000)})).json()).results||[])
    .filter(c=>["US","CA","MX"].includes(c.country_code)&&c.feature_code?.startsWith("PPL"));
  let hits=await get(q);
  if(!hits.length&&q.includes(","))hits=await get(q.split(",")[0]);
  return hits.sort((a,b)=>(b.population||0)-(a.population||0)).slice(0,6).map(c=>({at:[c.latitude,c.longitude],name:[c.name,c.admin1,c.country_code].filter(Boolean).join(", ")}));
}
let chosen=null,timer;
$("start").oninput=()=>{
  const typed=$("start").value,box=$("suggest");
  chosen=null;box.replaceChildren();clearTimeout(timer);
  if(typed.trim().length<3)return;
  timer=setTimeout(async()=>{
    const hits=await find(typed.trim()).catch(()=>null);
    if($("start").value!==typed)return;
    if(!hits?.length){box.textContent=hits?"No city by that name in the US, Canada or Mexico.":"City search didn’t respond. Type another letter to retry.";return}
    box.replaceChildren(...hits.map(c=>{const b=document.createElement("button");b.type="button";b.textContent=c.name;b.onclick=()=>{chosen=c;$("start").value=c.name;box.replaceChildren()};return b}));
  },300);
};
$("start").onkeydown=e=>{if(e.key==="Enter")$("suggest").querySelector("button")?.click()};

async function runPlan(opts){
  const out=$("out"),btn=$("go");
  const place=opts?.place??chosen;
  const want=opts?.want??+$("days").value;
  const count=Math.min(30,opts?.count??+$("count").value);
  const req=opts?.req??picked();
  const from=opts?.fromStr!==undefined?(opts.fromStr?dayNo(opts.fromStr):null):($("from").value?dayNo($("from").value):null);
  const fromStr=opts?.fromStr??$("from").value;
  const missing=[!place&&"a start city picked from the suggestions",!(want>=2)&&"the number of days (2 or more)",!(count>=1)&&"the number of ballparks"].filter(Boolean);
  if(missing.length){out.innerHTML=`<p class="warn">Still needed: ${missing.join(", ")}.</p>`;return}
  setCookie(COOKIE_KEY,{place,want,count,req,fromStr});
  btn.disabled=true;out.innerHTML="<p>Finding your route…</p>";
  try{
    const S=place.at;
    const data=await ready,info=prepare(data,dayNo(new Date().toLocaleDateString("en-CA")));
    const ds=Object.values(info.byTeam).flat().map(x=>x.d),lo=Math.min(...ds),hi=Math.max(...ds);
    if(from!==null&&(from<info.first||from>hi||from+want-1<lo)){out.innerHTML=`<p class="warn">The schedule has home games from ${date(lo)} to ${date(hi)}. Pick a start date in that range.${info.sample?" For next season, run the “Update MLB schedule” action.":""}</p>`;return}
    await new Promise(r=>setTimeout(r,30));
    let days=want,trip=null;
    while(!(trip=plan(info,S,days,count,req,from))&&days<want+20)days+=2;
    if(!trip){out.innerHTML="<p>No route fits these choices. Uncheck a far-off team, add days or change the start date, then plan again.</p>";return}
    const pts=[S,...trip.path.map(s=>getPark(s.team,s.g)),S];
    let legs=pts.slice(1).map((p,i)=>({h:hrs(pts[i],p),mi:miles(pts[i],p)})),real=false;
    try{const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${pts.map(p=>p[1]+","+p[0]).join(";")}?overview=false`,{signal:AbortSignal.timeout(8000)});
      legs=(await r.json()).routes[0].legs.map(l=>({h:l.duration/3600,mi:l.distance/1609.34}));real=true}catch{}
    const sum=k=>Math.round(legs.reduce((a,l)=>a+l[k],0));
    const places=[place.name,...trip.path.map(s=>`${s.g.venue.name}, ${getPark(s.team,s.g)[2]}`),place.name],maps=[];
    for(let i=0;i<places.length-1;i+=10){const seg=places.slice(i,i+11);maps.push("https://www.google.com/maps/dir/?"+new URLSearchParams({api:1,travelmode:"driving",origin:seg[0],destination:seg.at(-1),waypoints:seg.slice(1,-1).join("|")}))}
    const sign=(l,to)=>`<div class="sign"><b>${l.h.toFixed(1)} hours</b> ${Math.round(l.mi)} miles to ${to}${l.h>9?". Split this over "+need(l.h)+" days":""}</div>`;
    const back=need(legs.at(-1).h),end=trip.d+back;
    out.innerHTML=(info.sample?`<p class="warn">No upcoming games in the data yet, so this uses past dates as a sample. Run the “Update MLB schedule” action.</p>`:"")
    +(req.length>count?`<p class="warn">You picked ${req.length} must-see teams, so this trip has ${req.length} ballparks.</p>`:"")
    +(days>want?`<p class="warn">Your picks didn’t fit in ${want} days, so this trip allows ${days}.</p>`:"")
    +`<h2>${trip.path.length} ballparks in ${end-trip.depart+1} days</h2><p>Starting from ${esc(place.name)}. ${date(trip.depart)} to ${date(end)}. ${sum("h")} hours and ${sum("mi")} miles of driving${real?"":" (estimated)"}.</p>`
    +maps.map((u,i)=>`<a class="btn" target="_blank" href="${u}">Open in Google Maps${maps.length>1?", part "+(i+1):""}</a> `).join("")
    +trip.path.map((s,i)=>`${sign(legs[i],getPark(s.team,s.g)[2])}<article><img src="${s.g.home.logo}" alt=""><div><small>Day ${s.d-trip.depart+1}, ${date(s.d)}${s.g.season_type===1?" · Spring Training":""}</small><h3>${s.g.away.name} at ${nick(s.team)}</h3><p>${s.g.venue.name}, ${new Date(s.g.date).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",timeZoneName:"short"})}</p>${icon(stubhub(s),"stubhub.com",`StubHub tickets for ${s.team} on ${date(s.d)}`,"View on StubHub")}${s.g.espn_url?icon(s.g.espn_url,"espn.com","ESPN game page","View on ESPN"):""}</div></article>`).join("")
    +sign(legs.at(-1),esc(place.name.split(",")[0])+" (home)");
  }catch(e){console.error(e);out.innerHTML="<p>The schedule didn’t load. Open this page from GitHub Pages, not as a local file, and check that data/schedule.json exists.</p>"}
  finally{btn.disabled=false}
}

$("go").onclick=()=>runPlan();

// Restore last run from cookie on load
const saved=getCookie(COOKIE_KEY);
if(saved?.place){
  chosen=saved.place;
  $("start").value=saved.place.name||"";
  if(saved.want)$("days").value=saved.want;
  if(saved.count)$("count").value=saved.count;
  if(saved.fromStr!==undefined)$("from").value=saved.fromStr;
  if(Array.isArray(saved.req)){
    document.querySelectorAll("#teams input").forEach(i=>i.checked=saved.req.includes(i.value));
  }
}

ready.then(d=>{
  const l={};d.games.forEach(g=>l[g.home.name]=g.home.logo);
  const on=saved?.req?saved.req:picked();
  chips(l);
  document.querySelectorAll("#teams input").forEach(i=>i.checked=on.includes(i.value));
  if(saved?.place)runPlan(saved);
}).catch(()=>{});
}
