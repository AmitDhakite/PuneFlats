"use strict";
const AREAS=["Kharadi","Keshav Nagar","Wagholi","Mundhwa","Hadapsar","Chandan Nagar","Vadgaon Sheri","Viman Nagar"];
const AREA_COORDS={"Kharadi":[18.5516,73.9436],"Keshav Nagar":[18.5353,73.9397],"Wagholi":[18.5793,73.9787],"Mundhwa":[18.5362,73.9258],"Hadapsar":[18.5089,73.9260],"Chandan Nagar":[18.5620,73.9080],"Vadgaon Sheri":[18.5520,73.9140],"Viman Nagar":[18.5679,73.9143]};
const LANDMARKS=[["EON IT Park",18.5550,73.9510],["World Trade Center",18.5480,73.9410],["Phoenix Marketcity",18.5622,73.9167]];
const $=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem("pf_"+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem("pf_"+k,JSON.stringify(v))}catch(e){}}};
let listings=[],tab="all",view="list",map=null,markers=[];
let state=store.get("state",{}); // id -> {s:'short'|'rej',note:''}
let activeAreas=new Set(store.get("areas",["Kharadi","Keshav Nagar"]));
let userFb=store.get("userFb",[]);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const inr=n=>n?"₹"+Number(n).toLocaleString("en-IN"):"—";
function total(l){return (l.rent||0)+(l.maintenance||0)}
function tenantFit(l){const t=(l.tenant||"").toLowerCase();if(/couplefamily|family, company/.test(t))return"family";if(/family only|family$|families only/.test(t)&&!/bachelor|single|all|anyone/.test(t))return"family";if(/bachelor|single|all|couple|anyone/.test(t))return"bachelors";return"unknown"}
function availDate(l){if(!l.availableFrom||/immediate|now/i.test(l.availableFrom))return"2026-01-01";const d=new Date(l.availableFrom);return isNaN(d)?"2026-01-01":d.toISOString().slice(0,10)}
function filters(){return{source:$("fSource").value,budget:+$("fBudget").value,furn:$("fFurn").value,gated:$("fGated").checked,move:$("fMove").value,sort:$("fSort").value,q:$("search").value.trim().toLowerCase()}}
function visible(){
  const f=filters();let arr=listings.concat(userFb);
  arr=arr.filter(l=>{
    const st=state[l.id]?.s;
    if(tab==="shortlisted"&&st!=="short")return false;
    if(tab==="rejected"&&st!=="rej")return false;
    if(tab==="facebook"&&l.source!=="Facebook")return false;
    if(tab!=="rejected"&&st==="rej")return false;
    if(tab==="all"||tab==="facebook"){if(activeAreas.size&&!activeAreas.has(l.area))return false;}
    if(f.source&&l.source!==f.source)return false;
    if(tab!=="shortlisted"&&tab!=="rejected"&&total(l)>f.budget)return false;
    if(f.furn&&l.furnishing!==f.furn)return false;
    if(f.gated&&l.gated!=="yes")return false;
    if(f.move&&tab!=="shortlisted"&&tab!=="rejected"&&availDate(l)>f.move)return false;
    if(f.q&&!(l.title+" "+l.area+" "+(l.address||"")).toLowerCase().includes(f.q))return false;
    return true;
  });
  const fitScore=l=>tenantFit(l)==="bachelors"?0:tenantFit(l)==="unknown"?1:2;
  if(f.sort==="rentAsc")arr.sort((a,b)=>total(a)-total(b));
  else if(f.sort==="rentDesc")arr.sort((a,b)=>total(b)-total(a));
  else if(f.sort==="new")arr.sort((a,b)=>String(b.posted||"").localeCompare(String(a.posted||"")));
  else arr.sort((a,b)=>fitScore(a)-fitScore(b)||(total(a)>20000)-(total(b)>20000)||total(a)-total(b));
  return arr;
}
function mapsBtn(l){
  if(!l.society||/standalone|independent|building|house|villa/i.test(l.society))return"";
  const q=encodeURIComponent(l.society+" "+l.area+" Pune");
  return `<a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${q}">Google Maps</a>`;
}
function card(l){
  const st=state[l.id]?.s,fit=tenantFit(l),over=total(l)>20000;
  const tags=[
    `<span class="tag src">${esc(l.source)}</span>`,
    fit==="bachelors"?`<span class="tag good">Bachelors welcome</span>`:fit==="family"?`<span class="tag bad">Family only</span>`:"",
    l.gated==="yes"?`<span class="tag good">Gated</span>`:l.gated==="no"?`<span class="tag warn">Not gated</span>`:`<span class="tag">Gating not stated</span>`,
    over?`<span class="tag warn">Over budget, close</span>`:"",
    l.brokerage?`<span class="tag warn">Brokerage</span>`:""
  ].join("");
  const maint=l.maintenance===0?"maintenance included":l.maintenance?`+ ${inr(l.maintenance)} maintenance`:"maintenance not stated (rent only)";
  const dep=l.deposit?`Deposit ${typeof l.deposit==="number"?inr(l.deposit):esc(l.deposit)}`:"Deposit not stated";
  const avail=l.availableFrom?`Available: ${esc(l.availableFrom)}`:"Availability not stated";
  return `<article class="card flat" id="card-${esc(l.id)}">
    <h3>${esc(l.title)}</h3>
    <div class="rent">${inr(l.rent)}<small>/month · ${maint}</small></div>
    <div class="meta">${esc(l.area)}${l.address?" · "+esc(l.address):""}<br>${esc(l.furnishing||"Furnishing not stated")} · ${dep} · ${avail}${l.posted?" · Posted "+esc(l.posted):""}</div>
    <div class="tags">${tags}</div>
    ${l.amenities?`<p class="details">${esc(l.amenities)}</p>`:""}
    ${l.notes?`<p class="details">${esc(l.notes)}</p>`:""}
    <div class="actions">
      <button class="btn short ${st==="short"?"on":""}" data-act="short" data-id="${esc(l.id)}">${st==="short"?"★ Shortlisted":"☆ Shortlist"}</button>
      <button class="btn reject" data-act="rej" data-id="${esc(l.id)}">${st==="rej"?"Restore":"Reject"}</button>
      <a class="btn primary" target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">Contact / View exact listing</a>
      ${mapsBtn(l)}
      ${contactIds.has(l.id)?`<button class="btn" data-contact="${esc(l.id)}">🔒 Show contact</button>`:""}
    </div></article>`;
}
function render(){
  const arr=visible();
  const all=listings.concat(userFb);
  $("countAll").textContent="("+all.filter(l=>state[l.id]?.s!=="rej").length+")";
  $("countShort").textContent="("+all.filter(l=>state[l.id]?.s==="short").length+")";
  $("countRej").textContent="("+all.filter(l=>state[l.id]?.s==="rej").length+")";
  $("countFb").textContent="("+all.filter(l=>l.source==="Facebook"&&state[l.id]?.s!=="rej").length+")";
  $("fbExtra").classList.toggle("hidden",tab!=="facebook");
  $("compareWrap").classList.toggle("hidden",tab!=="compare");
  const showMap=view==="map"&&tab!=="compare";
  $("mapWrap").classList.toggle("hidden",!showMap);
  $("list").classList.toggle("hidden",showMap||tab==="compare");
  const f=filters();let fc=0;if(f.source)fc++;if(f.budget!==20000)fc++;if(f.furn)fc++;if(f.gated)fc++;if(f.move!=="2027-02-01")fc++;
  $("filterCount").textContent=fc;$("filterCount").classList.toggle("hidden",!fc);
  if(tab==="compare"){renderCompare();$("summary").textContent="";return}
  $("summary").textContent=arr.length+" flat"+(arr.length===1?"":"s")+" · areas: "+[...activeAreas].join(", ")+" · budget up to "+inr(f.budget);
  if(showMap){renderMap(arr);return}
  if(!arr.length){$("list").innerHTML=`<div class="card empty">No flats match. Try adding nearby areas above, widening the budget in Filters, or clearing search.</div>`;return}
  let html="",overStarted=false;
  for(const l of arr){
    if(total(l)>20000&&!overStarted&&(tab==="all"||tab==="facebook")){html+=`<h2 class="section-title">Over budget but close (₹20,001–₹23,000)</h2>`;overStarted=true}
    html+=card(l);
  }
  $("list").innerHTML=html;
}
function renderCompare(){
  const arr=listings.concat(userFb).filter(l=>state[l.id]?.s==="short");
  if(!arr.length){$("compareWrap").innerHTML=`<div class="card empty">Shortlist a few flats first, then compare them here side by side.</div>`;return}
  const rows=[["Flat",l=>esc(l.title)],["Rent",l=>inr(l.rent)+"/mo"],["Maintenance",l=>l.maintenance?inr(l.maintenance):"Not stated"],["Total",l=>inr(total(l))+"/mo"],["Deposit",l=>typeof l.deposit==="number"?inr(l.deposit):esc(l.deposit||"Not stated")],["Area",l=>esc(l.area)],["Furnishing",l=>esc(l.furnishing||"—")],["Gated",l=>esc(l.gated||"unknown")],["Available",l=>esc(l.availableFrom||"Not stated")],["Tenant fit",l=>tenantFit(l)],["Source",l=>esc(l.source)],["Listing",l=>`<a target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">Contact / View exact listing</a>`]];
  $("compareWrap").innerHTML=`<div style="overflow-x:auto"><table class="compare"><tr><th></th>${arr.map(l=>`<th>${esc(l.society||l.title)}</th>`).join("")}</tr>${rows.map(([k,fn])=>`<tr><th>${k}</th>${arr.map(l=>`<td>${fn(l)}</td>`).join("")}</tr>`).join("")}</table></div>`;
}
function jitter(id){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))%10000;return[((h%100)-50)/4000,(((h/100|0)%100)-50)/4000]}
function renderMap(arr){
  if(!window.L){$("map").innerHTML="<p style='padding:16px'>Map could not load. Use List view.</p>";return}
  if(!map){map=L.map("map").setView([18.545,73.935],12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap contributors",maxZoom:18}).addTo(map);
    for(const [n,la,lo] of LANDMARKS)L.marker([la,lo]).addTo(map).bindTooltip(n,{permanent:false});
  }
  markers.forEach(m=>m.remove());markers=[];
  const pts=[];
  for(const l of arr){
    const base=AREA_COORDS[l.area]||[18.545,73.935];const j=jitter(l.id);
    const lat=l.lat||base[0]+j[0],lng=l.lng||base[1]+j[1];pts.push([lat,lng]);
    const cls=state[l.id]?.s==="short"?"pin short":total(l)>20000?"pin over":"pin";
    const icon=L.divIcon({className:"",html:`<div class="${cls}">${state[l.id]?.s==="short"?"★ ":""}₹${Math.round(l.rent/100)/10}k</div>`,iconSize:null});
    const m=L.marker([lat,lng],{icon}).addTo(map);
    m.on("click",()=>{$("mapCard").innerHTML=card(l);$("mapCard").scrollIntoView({behavior:"smooth",block:"nearest"})});
    markers.push(m);
  }
  setTimeout(()=>{map.invalidateSize();if(pts.length)map.fitBounds(pts,{padding:[30,30],maxZoom:14})},60);
}
let toastTimer=null;
function toast(msg,undoFn){
  const t=$("toast");t.innerHTML=esc(msg)+(undoFn?` <button id="undoBtn">Undo</button>`:"");
  t.classList.remove("hidden");clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.add("hidden"),5000);
  if(undoFn)$("undoBtn").onclick=()=>{undoFn();t.classList.add("hidden");render()};
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const id=b.dataset.id,prev=state[id]?{...state[id]}:null;
  if(b.dataset.act==="short"){
    if(state[id]?.s==="short")delete state[id];else state[id]={s:"short"};
    store.set("state",state);render();
    toast(state[id]?"Shortlisted ★":"Removed from shortlist",()=>{prev?state[id]=prev:delete state[id];store.set("state",state)});
  }else{
    if(state[id]?.s==="rej")delete state[id];else state[id]={s:"rej"};
    store.set("state",state);render();
    toast(state[id]?"Rejected — hidden from list & map":"Restored",()=>{prev?state[id]=prev:delete state[id];store.set("state",state)});
  }
});
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(!b)return;tab=b.dataset.tab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));render()});
$("viewList").onclick=()=>{view="list";$("viewList").classList.add("active");$("viewMap").classList.remove("active");render()};
$("viewMap").onclick=()=>{view="map";$("viewMap").classList.add("active");$("viewList").classList.remove("active");render()};
$("search").addEventListener("input",render);
function renderChips(){
  $("areaChips").innerHTML=AREAS.map(a=>{
    const n=listings.concat(userFb).filter(l=>l.area===a&&state[l.id]?.s!=="rej").length;
    return `<button class="chip ${activeAreas.has(a)?"on":""}" data-area="${esc(a)}">${esc(a)} · ${n}</button>`;
  }).join("");
}
$("areaChips").addEventListener("click",e=>{const b=e.target.closest("[data-area]");if(!b)return;const a=b.dataset.area;activeAreas.has(a)?activeAreas.delete(a):activeAreas.add(a);if(!activeAreas.size)activeAreas.add("Kharadi");store.set("areas",[...activeAreas]);renderChips();render()});
const sheet=$("filterSheet"),backdrop=$("sheetBackdrop");
function openSheet(o){sheet.classList.toggle("hidden",!o);backdrop.classList.toggle("hidden",!o)}
$("filtersBtn").onclick=()=>openSheet(true);
$("sheetClose").onclick=()=>openSheet(false);
backdrop.onclick=()=>openSheet(false);
$("filterApply").onclick=()=>{openSheet(false);render()};
$("filterReset").onclick=()=>{$("fSource").value="";$("fBudget").value="20000";$("fFurn").value="";$("fGated").checked=false;$("fMove").value="2027-02-01";$("fSort").value="fit";render()};
for(const id of["fSource","fBudget","fFurn","fGated","fMove","fSort"])$(id).addEventListener("change",render);
$("refreshInfoBtn").onclick=()=>toast("Data gathered 31 Dec 2026 from NoBroker, Magicbricks, 99acres & Facebook groups. Confirm rent/availability on the exact listing.");
$("fbAdd").onclick=()=>{
  const url=$("fbLink").value.trim();
  if(!/^https?:\/\/(www\.)?facebook\.com\//.test(url)){$("fbMsg").textContent="Paste a valid Facebook post link.";return}
  if(listings.concat(userFb).some(l=>l.url===url)){$("fbMsg").textContent="That post is already in the list.";return}
  userFb.unshift({id:"fb-user-"+Date.now(),source:"Facebook",title:($("fbSociety").value.trim()||"Facebook group post")+" — 1 BHK",society:$("fbSociety").value.trim(),area:$("fbArea").value.trim()||"Kharadi",rent:+$("fbRent").value||0,maintenance:null,deposit:null,furnishing:$("fbFurn").value,gated:"unknown",tenant:"",availableFrom:"",url,posted:new Date().toISOString().slice(0,10)});
  store.set("userFb",userFb);$("fbMsg").textContent="Added ✓";renderChips();render();
};
fetch("data/listings.json").then(r=>r.json()).then(d=>{
  listings=d.listings||d;
  $("updated").textContent="Listings gathered: "+(d.updated||"31 Dec 2026")+" · "+listings.length+" flats. Shortlist/Reject are saved on this device.";
  renderChips();render();
}).catch(()=>{$("list").innerHTML=`<div class="card empty">Could not load listings data.</div>`});

// ---- Password-protected contacts (AES-GCM, PBKDF2; ciphertext only in repo) ----
let contactIds=new Set(), unlockedContacts=null;
try{const c=sessionStorage.getItem("pf_contacts");if(c)unlockedContacts=JSON.parse(c)}catch(e){}
fetch("data/contacts.enc.json").then(r=>r.json()).then(b=>{window._encBlob=b;contactIds=new Set(b.ids||[]);render()}).catch(()=>{});
async function unlockContacts(){
  if(unlockedContacts)return unlockedContacts;
  const pass=prompt("Enter the contacts passphrase:");
  if(!pass)return null;
  const b=window._encBlob;if(!b){alert("Contacts not loaded yet.");return null}
  const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  try{
    const km=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:b64(b.salt),iterations:b.iterations,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["decrypt"]);
    const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(b.iv)},key,b64(b.ciphertext));
    unlockedContacts=JSON.parse(new TextDecoder().decode(pt));
    try{sessionStorage.setItem("pf_contacts",JSON.stringify(unlockedContacts))}catch(e){}
    return unlockedContacts;
  }catch(e){alert("Wrong passphrase.");return null}
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-contact]");if(!b)return;
  const contacts=await unlockContacts();if(!contacts)return;
  const c=contacts[b.dataset.contact];if(!c)return;
  const phones=(c.phones||[]).map(n=>`<a class="btn" href="tel:+91${n}">📞 ${n}</a> <a class="btn" target="_blank" rel="noopener noreferrer" href="https://wa.me/91${n}">WhatsApp</a>`).join(" ");
  b.outerHTML=`<span class="contact-box">${c.name?esc(c.name)+" · ":""}${phones||"No number in post — message via the listing"}</span>`;
});
